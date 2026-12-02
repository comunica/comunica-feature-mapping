import type { IActionQueryParse, IActorQueryParseArgs, IActorQueryParseOutput } from '@comunica/bus-query-parse';
import { ActorQueryParse } from '@comunica/bus-query-parse';
import type { MediatorRdfParseHandle } from '@comunica/bus-rdf-parse';
import { KeysInitQuery } from '@comunica/context-entries';
import type { IActorTest, TestResult } from '@comunica/core';
import { failTest, passTestVoid } from '@comunica/core';
import type { ComunicaDataFactory } from '@comunica/types';
import { KeysQueryParseMapping, MappingAlgebraFactory } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import arrayifyStream from 'arrayify-stream';
import { Readable } from 'readable-stream';
import { RmlAlgebraFactory } from './rmlAlgebra';
import { createRmlAlgebraContext, rmlToAlgebraBuilder } from './toAlgebra';
import { lowerRmlAlgebra } from './toSparql';

/**
 * A comunica RML Query Parse Actor.
 * It parses an RML mapping in any RDF serialization (Turtle by default)
 * into an operation that constructs the quads the mapping generates.
 */
export class ActorQueryParseRml extends ActorQueryParse {
  public readonly mediatorRdfParse: MediatorRdfParseHandle;
  /**
   * The translator of mappings into algebra.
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
    // Parse the document of the mapping into quads
    const { handle } = await this.mediatorRdfParse.mediate({
      context: action.context,
      handle: {
        data: Readable.from([ action.query ]),
        metadata: { baseIRI: action.baseIRI },
        context: action.context,
      },
      handleMediaType: action.context.get(KeysQueryParseMapping.mappingMediaType) ?? 'text/turtle',
    });
    const mappingQuads: RDF.Quad[] = await arrayifyStream(handle.data);

    // Translate the quads of the mapping into the RML algebra
    const dataFactory: ComunicaDataFactory = action.context.getSafe(KeysInitQuery.dataFactory);
    const translationContext = createRmlAlgebraContext({
      mappingQuads,
      dataFactory,
      algebraFactory: new RmlAlgebraFactory(),
      baseIRI: action.baseIRI,
      mappingDirectory: action.context.get(KeysQueryParseMapping.mappingDirectory),
    });
    const rmlOperation = this.translator.readAndTranslateMapping(translationContext);

    // Lower the RML algebra into the SPARQL algebra
    const lowerContext = { dataFactory, algebraFactory: new MappingAlgebraFactory(dataFactory) };
    return { operation: lowerRmlAlgebra(rmlOperation, lowerContext) };
  }
}

export interface IActorQueryParseRmlArgs extends IActorQueryParseArgs {
  /**
   * The mediator to parse the RML mapping with.
   */
  mediatorRdfParse: MediatorRdfParseHandle;
}
