import type { IActionQueryParse, IActorQueryParseArgs, IActorQueryParseOutput } from '@comunica/bus-query-parse';
import { ActorQueryParse } from '@comunica/bus-query-parse';
import type { MediatorRdfParseHandle } from '@comunica/bus-rdf-parse';
import type { IMappingSourceResolver, MediatorResolveMappingSource } from '@comunica/bus-resolve-mapping-source';
import { KeysInitQuery } from '@comunica/context-entries';
import type { IActorTest, TestResult } from '@comunica/core';
import { failTest, passTestVoid } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import {
  createDistinctQuads,
  getMappingSources,
  KeysQueryParseMapping,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import {
  createRmlAlgebraContext,
  lowerRmlDataset,
  MappingAlgebraFactory,
  rmlToAlgebraBuilder,
} from '@traqula/algebra-rml-alpha';
import arrayifyStream from 'arrayify-stream';
import { Readable } from 'readable-stream';
import { dropStrOfStringLiterals } from './dropStrOfStringLiterals';
import { equatePartsOfJoinKeys } from './equatePartsOfJoinKeys';
import { mergeVariablesOfSingleValuedReferences } from './mergeVariablesOfSingleValuedReferences';
import { optimizeExpressions } from './optimizeExpressions';
import type { ReferenceFactsGetter } from './ReferenceFactsGetter';
import { simplifyStringLiteralGeneratorsOfOneVaryingPart } from './simplifyStringLiteralGeneratorsOfOneVaryingPart';

/**
 * A comunica RML Query Parse Actor.
 * It parses an RML mapping in any RDF serialization (Turtle by default), translates it into the RML algebra, and
 * lowers that into an operation that constructs the quads the mapping generates, with SOURCE operations that name
 * their logical source.
 * It then simplifies that operation by what the reference formulations declare about their references, and by what
 * the term generators of a mapping give, one fact per step.
 */
export class ActorQueryParseRml extends ActorQueryParse {
  public readonly mediatorRdfParse: MediatorRdfParseHandle;
  public readonly mediatorResolveMappingSource: MediatorResolveMappingSource;
  /**
   * The translator into the RML algebra, which is safe to share as a translation runs synchronously.
   */
  private readonly translator = rmlToAlgebraBuilder.build();

  public constructor(args: IActorQueryParseRmlArgs) {
    super(args);
    this.mediatorRdfParse = args.mediatorRdfParse;
    this.mediatorResolveMappingSource = args.mediatorResolveMappingSource;
  }

  public async test(action: IActionQueryParse): Promise<TestResult<IActorTest>> {
    if (action.queryFormat?.language !== 'rml') {
      return failTest('This actor can only parse RML mappings');
    }
    return passTestVoid();
  }

  public async run(action: IActionQueryParse): Promise<IActorQueryParseOutput> {
    const constructs = await this.translateConstructs(await this.parseMapping(action), action.context);
    const algebraFactory = new AlgebraFactory(action.context.getSafe(KeysInitQuery.dataFactory));
    return { operation: createDistinctQuads(constructs, algebraFactory) };
  }

  /**
   * Translate the quads of a mapping into the RML algebra, lower that into constructs that together give the
   * quads of the mapping, and simplify those.
   * @param mappingQuads The quads of the mapping.
   * @param context The context, with the base IRI and the entries of KeysQueryParseMapping.
   * @return A construct per normalized triples map and kind of graph, with SOURCE operations that are not assigned.
   */
  public async translateConstructs(mappingQuads: RDF.Quad[], context: IActionContext): Promise<Algebra.Construct[]> {
    const dataFactory = context.getSafe(KeysInitQuery.dataFactory);
    const rmlAlgebra = this.translator.readAndTranslateMapping(createRmlAlgebraContext({
      mappingQuads,
      dataFactory,
      baseIRI: context.get(KeysInitQuery.baseIRI),
      mappingDirectory: context.get(KeysQueryParseMapping.mappingDirectory),
    }));
    const loweringContext = {
      dataFactory,
      algebraFactory: new MappingAlgebraFactory(dataFactory),
      blankNodeScope: context.get(KeysQueryParseMapping.blankNodeScope) ?? '',
    };
    const constructs = lowerRmlDataset(rmlAlgebra, loweringContext)
      .map(construct => optimizeExpressions(construct, loweringContext));

    const algebraFactory = new AlgebraFactory(dataFactory);
    const getReferenceFacts = await this.createReferenceFactsGetter(constructs, context);
    // Each step simplifies by one fact. As an example, a referencing object map that joins a CSV file with itself on
    // the column `city` is lowered into:
    //   Join( SOURCE(?a0 ← id, ?a1 ← city)   BIND(to-literal(xsd:string, ?a1) AS ?key),
    //         SOURCE(?a2 ← city, ?a3 ← city) BIND(to-literal(xsd:string, ?a3) AS ?key) )
    return constructs.map((construct) => {
      // 1. CSV declares one value per column and record, so ?a3 is ?a2:
      //      SOURCE(?a2 ← city) BIND(to-literal(xsd:string, ?a2) AS ?key)
      const withMergedVariables = mergeVariablesOfSingleValuedReferences(construct, getReferenceFacts);
      // 2. An xsd:string literal of one varying part is the STR of that part:
      //      BIND(STR(?a1) AS ?key) and BIND(STR(?a2) AS ?key)
      const withSimplifiedGenerators =
        simplifyStringLiteralGeneratorsOfOneVaryingPart(withMergedVariables, algebraFactory);
      // 3. A key that is still a term generator, such as to-literal(xsd:string, "city ", ?a1), is `city ` and one
      //    part. Two such keys are the same term exactly if their parts have the same text, so both operands bind
      //    the text of that part too:
      //      BIND(STR(?a1) AS ?keyPart) and BIND(STR(?a2) AS ?keyPart)
      const withEquatedParts = equatePartsOfJoinKeys(withSimplifiedGenerators, algebraFactory);
      // 4. CSV declares its values to be xsd:string literals, of which the STR is the literal itself:
      //      BIND(?a1 AS ?key) and BIND(?a2 AS ?key), or BIND(?a1 AS ?keyPart) and BIND(?a2 AS ?keyPart)
      const withoutStrOfStringLiterals = dropStrOfStringLiterals(withEquatedParts, getReferenceFacts);
      // The join is now on copies of ?a1 and ?a2, so an optimizer can tell that its second operand is redundant,
      // without knowing of CSV or of to-literal.
      return withoutStrOfStringLiterals;
    });
  }

  /**
   * Ask the resolver of each reference formulation that the SOURCE operations name for what it declares.
   * @param operations The lowered operations.
   * @param context The context to mediate with.
   * @return Gives what a reference formulation declares about a reference, which is nothing if it has no resolver:
   *   reading its data fails later, with the message of the bus.
   */
  private async createReferenceFactsGetter(
    operations: Algebra.Operation[],
    context: IActionContext,
  ): Promise<ReferenceFactsGetter> {
    const resolversByReferenceFormulation = new Map<string, IMappingSourceResolver | undefined>();
    for (const { referenceFormulation } of operations.flatMap(getMappingSources)) {
      if (!resolversByReferenceFormulation.has(referenceFormulation)) {
        const output = await this.mediatorResolveMappingSource.mediateTestable({ referenceFormulation, context });
        resolversByReferenceFormulation.set(referenceFormulation, output.get()?.mappingSourceResolver);
      }
    }
    return ({ referenceFormulation }, reference) =>
      resolversByReferenceFormulation.get(referenceFormulation)?.getReferenceFacts(reference) ?? {};
  }

  /**
   * Parse the mapping of an action into quads.
   * Its relative IRIs follow the base IRI of the action, such as the URL of the mapping, or else that of the context,
   * which is also the base IRI of the terms that the mapping generates.
   * @param action The action with the mapping.
   * @return The quads of the mapping.
   */
  public async parseMapping(action: IActionQueryParse): Promise<RDF.Quad[]> {
    const { handle } = await this.mediatorRdfParse.mediate({
      context: action.context,
      handle: {
        data: Readable.from([ action.query ]),
        metadata: { baseIRI: action.baseIRI ?? action.context.get(KeysInitQuery.baseIRI) },
        context: action.context,
      },
      handleMediaType: action.context.get(KeysQueryParseMapping.mappingMediaType) ?? 'text/turtle',
    });
    return arrayifyStream(handle.data);
  }
}

export interface IActorQueryParseRmlArgs extends IActorQueryParseArgs {
  /**
   * The mediator to parse the RML mapping with.
   */
  mediatorRdfParse: MediatorRdfParseHandle;
  /**
   * The mediator to get the resolver of a reference formulation with, which declares what its references give.
   */
  mediatorResolveMappingSource: MediatorResolveMappingSource;
}
