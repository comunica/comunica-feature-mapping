import type { IActionQueryParse, IActorQueryParseArgs, IActorQueryParseOutput } from '@comunica/bus-query-parse';
import { ActorQueryParse } from '@comunica/bus-query-parse';
import type { MediatorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import type { MediatorRdfParseHandle } from '@comunica/bus-rdf-parse';
import { KeysDereference, KeysInitQuery } from '@comunica/context-entries';
import type { IActorTest, TestResult } from '@comunica/core';
import { ActionContext, failTest, passTestVoid } from '@comunica/core';
import type { ComunicaDataFactory, IActionContext, IQuerySourceWrapper } from '@comunica/types';
import type { IQuerySourceUnidentifiedLogicalSource } from '@comunica/utils-mapping';
import {
  KeysQueryParseMapping,
  MappingAlgebraFactory,
  QUERY_SOURCE_TYPE_LOGICAL_SOURCE,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import arrayifyStream from 'arrayify-stream';
import { Readable } from 'readable-stream';
import { RmlMappingGraph } from './RmlMappingGraph';
import type { RmlTriplesMap } from './toAlgebra';
import { getLogicalSourceKey, rmlReadBuilder, rmlTranslateBuilder } from './toAlgebra';

/**
 * A comunica RML Query Parse Actor.
 * It parses an RML mapping in any RDF serialization (Turtle by default)
 * into an operation that constructs the quads the mapping generates.
 */
export class ActorQueryParseRml extends ActorQueryParse {
  public readonly mediatorRdfParse: MediatorRdfParseHandle;
  public readonly mediatorQuerySourceIdentify: MediatorQuerySourceIdentify;
  /**
   * The reader of mappings into the model of their triples maps.
   * It keeps the context of the run in progress, which is safe to share as reading runs synchronously.
   */
  private readonly reader = rmlReadBuilder.build();
  /**
   * The translator of the model into algebra, which shares its context like the reader.
   */
  private readonly translator = rmlTranslateBuilder.build();

  public constructor(args: IActorQueryParseRmlArgs) {
    super(args);
    this.mediatorRdfParse = args.mediatorRdfParse;
    this.mediatorQuerySourceIdentify = args.mediatorQuerySourceIdentify;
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

    // Read the quads of the mapping into triples maps, and translate these into an algebra operation
    const dataFactory: ComunicaDataFactory = action.context.getSafe(KeysInitQuery.dataFactory);
    const triplesMaps = this.reader.readMapping({
      mapping: new RmlMappingGraph(mappingQuads, dataFactory),
      dataFactory,
      baseIRI: action.baseIRI,
      mappingDirectory: action.context.get(KeysQueryParseMapping.mappingDirectory),
    });
    const operation = this.translator.translateMapping({
      dataFactory,
      algebraFactory: new MappingAlgebraFactory(dataFactory),
      logicalSources: await this.identifyLogicalSources(triplesMaps, action.context),
    }, triplesMaps);
    return { operation };
  }

  /**
   * Identify the logical sources of triples maps, once for all logical sources that read the same data.
   * @param triplesMaps The triples maps of a mapping.
   * @param context The context to identify the sources with.
   * @return The identified sources, by the key that {@link getLogicalSourceKey} gives.
   */
  protected async identifyLogicalSources(
    triplesMaps: RmlTriplesMap[],
    context: IActionContext,
  ): Promise<Map<string, IQuerySourceWrapper>> {
    // A mapping that may not read local files, such as a remote one, can not make its logical sources do so
    const sourceContext = context.get(KeysDereference.blockFileAccess) ?
      new ActionContext().set(KeysDereference.blockFileAccess, true) :
      undefined;
    const querySourcesUnidentified = new Map<string, IQuerySourceUnidentifiedLogicalSource>();
    for (const { logicalSource } of triplesMaps) {
      querySourcesUnidentified.set(getLogicalSourceKey(logicalSource), {
        type: QUERY_SOURCE_TYPE_LOGICAL_SOURCE,
        value: logicalSource.sourceUrl,
        referenceFormulation: logicalSource.referenceFormulation,
        context: sourceContext,
      });
    }
    return new Map(await Promise.all([ ...querySourcesUnidentified ]
      .map(async([ key, querySourceUnidentified ]): Promise<[string, IQuerySourceWrapper]> =>
        [ key, (await this.mediatorQuerySourceIdentify.mediate({ querySourceUnidentified, context })).querySource ])));
  }
}

export interface IActorQueryParseRmlArgs extends IActorQueryParseArgs {
  /**
   * The mediator to parse the RML mapping with.
   */
  mediatorRdfParse: MediatorRdfParseHandle;
  /**
   * The mediator to identify the logical sources of the mapping with.
   */
  mediatorQuerySourceIdentify: MediatorQuerySourceIdentify;
}
