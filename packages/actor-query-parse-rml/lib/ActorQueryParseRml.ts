import type { MediatorFunctionFactory, MediatorFunctionFactoryUnsafe } from '@comunica/bus-function-factory';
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
import type { CallShapeDescriber } from '@comunica/utils-mapping';
import {
  createCallShapeDescriber,
  createDistinctQuads,
  getMappingSources,
  isShapedExpressionFunction,
  isSimplifiableExpressionFunction,
  KeysQueryParseMapping,
  resolveCalledFunctions,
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
import { dropStringConversionsOfStrings } from './dropStringConversionsOfStrings';
import { equateHolesOfJoinKeys } from './equateHolesOfJoinKeys';
import { optimizeExpressions } from './optimizeExpressions';
import type { ReferenceDescriber } from './ReferenceDescriber';
import { NO_REFERENCE_FACTS } from './ReferenceDescriber';
import { shareSingleValuedReferenceVariables } from './shareSingleValuedReferenceVariables';
import type { FunctionCallSimplifier } from './simplifyFunctionCalls';
import { simplifyFunctionCalls } from './simplifyFunctionCalls';

/**
 * A comunica RML Query Parse Actor.
 * It parses an RML mapping in any RDF serialization (Turtle by default), translates it into the RML algebra, and
 * lowers that into an operation that constructs the quads the mapping generates, with SOURCE operations that name
 * their logical source.
 * It then simplifies that operation by what the reference formulations and the functions it calls declare about
 * themselves, one fact per step.
 */
export class ActorQueryParseRml extends ActorQueryParse {
  public readonly mediatorRdfParse: MediatorRdfParseHandle;
  public readonly mediatorResolveMappingSource: MediatorResolveMappingSource;
  public readonly mediatorFunctionFactory: MediatorFunctionFactory;
  /**
   * The translator into the RML algebra, which is safe to share as a translation runs synchronously.
   */
  private readonly translator = rmlToAlgebraBuilder.build();

  public constructor(args: IActorQueryParseRmlArgs) {
    super(args);
    this.mediatorRdfParse = args.mediatorRdfParse;
    this.mediatorResolveMappingSource = args.mediatorResolveMappingSource;
    this.mediatorFunctionFactory = <MediatorFunctionFactory> args.mediatorFunctionFactory;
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
    const describeReference = await this.createReferenceDescriber(constructs, context);
    const simplifyFunctionCall = await this.createFunctionCallSimplifier(constructs, context, algebraFactory);
    const describeCallShape = await this.createCallShapeDescriber(constructs, context, algebraFactory);
    // Each step rewrites by one fact, which its owner declares. As an example, a referencing object map that joins a
    // CSV file with itself on the column `city` is lowered into:
    //   Join( SOURCE(?a0 ← id, ?a1 ← city)   BIND(to-literal(xsd:string, ?a1) AS ?key),
    //         SOURCE(?a2 ← city, ?a3 ← city) BIND(to-literal(xsd:string, ?a3) AS ?key) )
    return constructs.map((construct) => {
      // 1. CSV declares one value per column and record, so ?a3 is ?a2:
      //      SOURCE(?a2 ← city) BIND(to-literal(xsd:string, ?a2) AS ?key)
      const withSharedVariables = shareSingleValuedReferenceVariables(construct, describeReference);
      // 2. to-literal declares that its xsd:string of one part is the STR of that part:
      //      BIND(STR(?a1) AS ?key) and BIND(STR(?a2) AS ?key)
      const withSimplifiedCalls = simplifyFunctionCalls(withSharedVariables, simplifyFunctionCall);
      // 3. A key that is still a call, such as to-literal(xsd:string, "city ", ?a1), has the shape that its function
      //    declares: `city ` and a hole. The equation between two such keys holds exactly if their holes are equal,
      //    so both operands bind the text of that hole too:
      //      BIND(STR(?a1) AS ?keyPart) and BIND(STR(?a2) AS ?keyPart)
      const withEquatedHoles = equateHolesOfJoinKeys(withSimplifiedCalls, describeCallShape, algebraFactory);
      // 4. CSV declares its values to be xsd:string literals, of which the STR is the literal itself:
      //      BIND(?a1 AS ?key) and BIND(?a2 AS ?key), or BIND(?a1 AS ?keyPart) and BIND(?a2 AS ?keyPart)
      const withoutStringConversions = dropStringConversionsOfStrings(withEquatedHoles, describeReference);
      // The join is now on copies of ?a1 and ?a2, so an optimizer can tell that its second operand is redundant,
      // without knowing of CSV or of to-literal.
      return withoutStringConversions;
    });
  }

  /**
   * Ask the resolver of each reference formulation that the SOURCE operations name for what it declares.
   * @param operations The lowered operations.
   * @param context The context to mediate with.
   * @return Gives what a reference formulation declares about a reference, which is nothing if it has no resolver:
   *   reading its data fails later, with the message of the bus.
   */
  public async createReferenceDescriber(
    operations: Algebra.Operation[],
    context: IActionContext,
  ): Promise<ReferenceDescriber> {
    const mappingSourceResolvers = new Map<string, IMappingSourceResolver | undefined>();
    for (const { referenceFormulation } of operations.flatMap(getMappingSources)) {
      if (!mappingSourceResolvers.has(referenceFormulation)) {
        const output = await this.mediatorResolveMappingSource.mediateTestable({ referenceFormulation, context });
        mappingSourceResolvers.set(referenceFormulation, output.get()?.mappingSourceResolver);
      }
    }
    return ({ referenceFormulation }, reference) =>
      mappingSourceResolvers.get(referenceFormulation)?.describeReference(reference) ?? NO_REFERENCE_FACTS;
  }

  /**
   * Ask each function that the operations call for the simpler expressions it declares for calls of itself.
   * @param operations The lowered operations.
   * @param context The context to mediate with.
   * @param algebraFactory The factory that the functions create simpler expressions with.
   * @return Gives the simpler expression of a call, which is none for a function that declares none.
   */
  public async createFunctionCallSimplifier(
    operations: Algebra.Operation[],
    context: IActionContext,
    algebraFactory: AlgebraFactory,
  ): Promise<FunctionCallSimplifier> {
    const simplifiableFunctions = await resolveCalledFunctions(
      operations,
      functionName => this.resolveFunction(functionName, context),
      isSimplifiableExpressionFunction,
    );
    return (functionName, args) => simplifiableFunctions.get(functionName)?.simplifyCall(args, algebraFactory);
  }

  /**
   * Ask each function that the operations call for the shape it declares for the terms that its calls give.
   * @param operations The lowered operations.
   * @param context The context to mediate with.
   * @param algebraFactory The factory that the functions create the expressions of holes with.
   * @return Gives the shape of a call, which is none for a function that declares none.
   */
  public async createCallShapeDescriber(
    operations: Algebra.Operation[],
    context: IActionContext,
    algebraFactory: AlgebraFactory,
  ): Promise<CallShapeDescriber> {
    const shapedFunctions = await resolveCalledFunctions(
      operations,
      functionName => this.resolveFunction(functionName, context),
      isShapedExpressionFunction,
    );
    return createCallShapeDescriber(shapedFunctions, algebraFactory);
  }

  /**
   * Get the function of a name from the function factory.
   * @param functionName The name of the function.
   * @param context The context to mediate with.
   * @return The function, or undefined if no actor creates it: calling it fails later, with the message of the bus.
   */
  public async resolveFunction(functionName: string, context: IActionContext): Promise<object | undefined> {
    return (await this.mediatorFunctionFactory.mediateTestable({ functionName, context })).get();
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
  /**
   * The mediator to get the functions that a mapping calls with, which declare simpler expressions for their calls
   * and the shapes of the terms they give.
   */
  mediatorFunctionFactory: MediatorFunctionFactoryUnsafe;
}
