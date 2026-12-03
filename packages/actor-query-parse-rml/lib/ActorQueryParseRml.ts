import type { IActionQueryParse, IActorQueryParseArgs, IActorQueryParseOutput } from '@comunica/bus-query-parse';
import { ActorQueryParse } from '@comunica/bus-query-parse';
import type { MediatorRdfParseHandle } from '@comunica/bus-rdf-parse';
import { KeysInitQuery } from '@comunica/context-entries';
import type { IActorTest, TestResult } from '@comunica/core';
import { failTest, passTestVoid } from '@comunica/core';
import type { ComunicaDataFactory } from '@comunica/types';
import { KeysQueryParseMapping, MappingAlgebraFactory } from '@comunica/utils-mapping';
import arrayifyStream from 'arrayify-stream';
import { Readable } from 'readable-stream';
import type { RmlAlgebra } from './rmlAlgebra';
import { createRmlAlgebraContext, rmlToAlgebraBuilder } from './toRmlAlgebra';
import { lowerRmlAlgebra, optimizeExpressions } from './transformToSparql';

/**
 * A comunica RML Query Parse Actor.
 * It parses an RML mapping in any RDF serialization (Turtle by default)
 * into an operation that constructs the quads the mapping generates.
 */
export class ActorQueryParseRml extends ActorQueryParse {
  public readonly mediatorRdfParse: MediatorRdfParseHandle;
  /**
   * The translator of mappings into the RML algebra.
   * It keeps the context of the run in progress, which is safe to share as a translation runs synchronously.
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
    const dataFactory: ComunicaDataFactory = action.context.getSafe(KeysInitQuery.dataFactory);
    const lowerContext = { dataFactory, algebraFactory: new MappingAlgebraFactory(dataFactory) };
    const operation = lowerRmlAlgebra(await this.translateToRmlAlgebra(action), lowerContext);
    return { operation: optimizeExpressions(operation, lowerContext) };
  }

  /**
   * Parse the RML mapping of an action, and translate it into the RML algebra.
   * @param action The action with the mapping.
   * @return The RML algebra of the mapping.
   */
  public async translateToRmlAlgebra(action: IActionQueryParse): Promise<RmlAlgebra.Union> {
    const { handle } = await this.mediatorRdfParse.mediate({
      context: action.context,
      handle: {
        data: Readable.from([ action.query ]),
        metadata: { baseIRI: action.baseIRI },
        context: action.context,
      },
      handleMediaType: action.context.get(KeysQueryParseMapping.mappingMediaType) ?? 'text/turtle',
    });
    return this.translator.readAndTranslateMapping(createRmlAlgebraContext({
      mappingQuads: await arrayifyStream(handle.data),
      dataFactory: action.context.getSafe(KeysInitQuery.dataFactory),
      baseIRI: action.baseIRI,
      mappingDirectory: action.context.get(KeysQueryParseMapping.mappingDirectory),
    }));
  }
}

export interface IActorQueryParseRmlArgs extends IActorQueryParseArgs {
  /**
   * The mediator to parse the RML mapping with.
   */
  mediatorRdfParse: MediatorRdfParseHandle;
}
