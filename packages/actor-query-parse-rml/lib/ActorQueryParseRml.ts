import type { IActionQueryParse, IActorQueryParseArgs, IActorQueryParseOutput } from '@comunica/bus-query-parse';
import { ActorQueryParse } from '@comunica/bus-query-parse';
import type { MediatorRdfParseHandle } from '@comunica/bus-rdf-parse';
import { KeysInitQuery } from '@comunica/context-entries';
import type { IActorTest, TestResult } from '@comunica/core';
import { failTest, passTestVoid } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { KeysQueryParseMapping } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import {
  createRmlAlgebraContext,
  lowerRmlDataset,
  MappingAlgebraFactory,
  rmlToAlgebraBuilder,
} from '@traqula/algebra-rml-alpha';
import arrayifyStream from 'arrayify-stream';
import { Readable } from 'readable-stream';
import { shareCsvColumnVariables } from './csvSources';
import { optimizeExpressions } from './optimizeExpressions';

/**
 * A comunica RML Query Parse Actor.
 * It parses an RML mapping in any RDF serialization (Turtle by default), translates it into the RML algebra, and
 * lowers that into an operation that constructs the quads the mapping generates, with SOURCE operations that name
 * their logical source.
 */
export class ActorQueryParseRml extends ActorQueryParse {
  public readonly mediatorRdfParse: MediatorRdfParseHandle;
  /**
   * The translator into the RML algebra, which is safe to share as a translation runs synchronously.
   */
  private readonly translator = rmlToAlgebraBuilder.build();

  public constructor(args: IActorQueryParseRmlArgs) {
    super(args);
    this.mediatorRdfParse = args.mediatorRdfParse;
  }

  public async test(action: IActionQueryParse): Promise<TestResult<IActorTest>> {
    if (action.queryFormat?.language !== 'rml') {
      return failTest('This actor can only parse RML mappings');
    }
    return passTestVoid();
  }

  public async run(action: IActionQueryParse): Promise<IActorQueryParseOutput> {
    const constructs = this.translateConstructs(await this.parseMapping(action), action.context);
    const algebraFactory = new AlgebraFactory(action.context.getSafe(KeysInitQuery.dataFactory));
    return { operation: ActorQueryParseRml.createDistinctQuads(constructs, algebraFactory) };
  }

  /**
   * Translate the quads of a mapping into the RML algebra, and lower that into constructs that together give the
   * quads of the mapping.
   * @param mappingQuads The quads of the mapping.
   * @param context The context, with the base IRI and the entries of KeysQueryParseMapping.
   * @return A construct per normalized triples map and kind of graph, with SOURCE operations that are not assigned.
   */
  public translateConstructs(mappingQuads: RDF.Quad[], context: IActionContext): Algebra.Construct[] {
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
    return lowerRmlDataset(rmlAlgebra, loweringContext)
      .map(construct => optimizeExpressions(shareCsvColumnVariables(construct), loweringContext));
  }

  /**
   * Combine constructs into one operation that gives each of their quads once, which Comunica can evaluate, though
   * SPARQL has no union or distinct of quads.
   * @param constructs The constructs.
   * @param algebraFactory The factory of the SPARQL algebra.
   * @return The distinct union of the constructs.
   */
  public static createDistinctQuads(constructs: Algebra.Construct[], algebraFactory: AlgebraFactory): Algebra.Distinct {
    if (constructs.length === 0) {
      return algebraFactory.createDistinct(algebraFactory.createConstruct(algebraFactory.createValues([], []), []));
    }
    const quads = constructs.length === 1 ? constructs[0] : algebraFactory.createUnion(constructs);
    return algebraFactory.createDistinct(quads);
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
}
