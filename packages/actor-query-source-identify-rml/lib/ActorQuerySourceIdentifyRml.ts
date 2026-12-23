import type { MediatorDereference } from '@comunica/bus-dereference';
import { getMediaTypeFromExtension } from '@comunica/bus-dereference';
import type { MediatorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import type { MediatorQueryOperation } from '@comunica/bus-query-operation';
import type { MediatorQueryParse } from '@comunica/bus-query-parse';
import type {
  IActionQuerySourceIdentify,
  IActorQuerySourceIdentifyArgs,
  IActorQuerySourceIdentifyOutput,
} from '@comunica/bus-query-source-identify';
import { ActorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import { KeysDereference, KeysInitQuery, KeysQueryOperation } from '@comunica/context-entries';
import type { IActorTest, TestResult } from '@comunica/core';
import { ActionContext, failTest, passTestVoidWithSideData } from '@comunica/core';
import type { ComunicaDataFactory, IActionContext } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import {
  createDistinctQuads,
  getOutermostConstructs,
  KeysQueryParseMapping,
  mapMappingSources,
} from '@comunica/utils-mapping';
import { stringify as stringifyStream } from '@jeswr/stream-to-string';
import { QuerySourceRml } from './QuerySourceRml';
import type { IQuerySourceUnidentifiedRml } from './QuerySourceUnidentifiedRml';
import { isQuerySourceUnidentifiedRml, QUERY_SOURCE_TYPE_RML } from './QuerySourceUnidentifiedRml';
import type { IViewDefinition } from './unfold/ViewDefinition';
import { createViewDefinitionConstructs, createViewDefinitions } from './unfold/ViewDefinition';

/**
 * The query format of an RML mapping.
 */
const RML_QUERY_FORMAT = { language: 'rml', version: '1.0' };

/**
 * A comunica RML Query Source Identify Actor.
 * It identifies an RML mapping as a view with the quads that the mapping generates.
 * It fetches the mapping, and has it parsed as a query in the language rml, so the RML query parse actor decides how
 * a mapping is read and translated.
 * It optimizes each quad of the mapping once, so that the patterns unfolded over it start from the optimized quads.
 */
export class ActorQuerySourceIdentifyRml extends ActorQuerySourceIdentify<IQuerySourceUnidentifiedRml> {
  public readonly mediatorDereference: MediatorDereference;
  public readonly mediatorQueryParse: MediatorQueryParse;
  public readonly mediatorOptimizeQueryOperation: MediatorOptimizeQueryOperation;
  public readonly mediatorQueryOperation: MediatorQueryOperation;
  public readonly mediaMappings: Record<string, string>;

  /**
   * @param args - @defaultNested {{
   *   "ttl":      "text/turtle",
   *   "turtle":   "text/turtle",
   *   "nt":       "application/n-triples",
   *   "ntriples": "application/n-triples",
   *   "nq":       "application/n-quads",
   *   "nquads":   "application/n-quads",
   *   "rdf":      "application/rdf+xml",
   *   "rdfxml":   "application/rdf+xml",
   *   "owl":      "application/rdf+xml",
   *   "n3":       "text/n3",
   *   "trig":     "application/trig",
   *   "jsonld":   "application/ld+json",
   *   "json":     "application/json"
   * }} mediaMappings
   */
  public constructor(args: IActorQuerySourceIdentifyRmlArgs) {
    super(args);
    this.mediatorDereference = args.mediatorDereference;
    this.mediatorQueryParse = args.mediatorQueryParse;
    this.mediatorOptimizeQueryOperation = args.mediatorOptimizeQueryOperation;
    this.mediatorQueryOperation = args.mediatorQueryOperation;
    this.mediaMappings = args.mediaMappings;
  }

  public async test(action: IActionQuerySourceIdentify): Promise<TestResult<IActorTest, IQuerySourceUnidentifiedRml>> {
    const { querySourceUnidentified } = action;
    if (!isQuerySourceUnidentifiedRml(querySourceUnidentified)) {
      return failTest(`${this.name} requires a query source of type ${QUERY_SOURCE_TYPE_RML} with the URL of a mapping as value.`);
    }
    return passTestVoidWithSideData(querySourceUnidentified);
  }

  public async run(
    action: IActionQuerySourceIdentify,
    { value, baseIRI, blankNodeScope, context: sourceContext }: IQuerySourceUnidentifiedRml,
  ): Promise<IActorQuerySourceIdentifyOutput> {
    // The context of the source can hold what is needed to fetch the mapping, such as credentials
    let context = sourceContext ? action.context.merge(sourceContext) : action.context;
    const { data, url, mediaType } = await this.mediatorDereference.mediate({ url: value, context });
    const mapping = await stringifyStream(data);

    // The media type of the response, or else that of the extension of the URL, or else the default of the parser
    // eslint-disable-next-line ts/prefer-nullish-coalescing
    const mappingMediaType = mediaType || getMediaTypeFromExtension(url, this.mediaMappings);
    if (mappingMediaType) {
      context = context.set(KeysQueryParseMapping.mappingMediaType, mappingMediaType);
    }
    // Without a base IRI of its own, the mapping has the default one, and not that of the query
    context = baseIRI === undefined ?
      context.delete(KeysInitQuery.baseIRI) :
      context.set(KeysInitQuery.baseIRI, baseIRI);
    context = context
      .set(KeysQueryParseMapping.mappingDirectory, new URL('.', url).href)
      .set(KeysQueryParseMapping.blankNodeScope, blankNodeScope ?? url);
    // The relative IRIs of the mapping itself follow its URL
    const { operation } = await this.mediatorQueryParse
      .mediate({ query: mapping, queryFormat: RML_QUERY_FORMAT, baseIRI: url, context });

    // The context of the source is meant for the origin that it names, and not for one that this redirects to
    const isRedirected = URL.canParse(value) && new URL(value).origin !== new URL(url).origin;
    const logicalSourceContext = isRedirected ? undefined : sourceContext;
    // Each SOURCE operation takes the context to read its logical source with along, to where it is evaluated
    const constructs = getOutermostConstructs(operation)
      .map(construct => mapMappingSources(construct, mappingSource => ({
        ...mappingSource,
        metadata: {
          ...mappingSource.metadata,
          sourceContext: ActorQuerySourceIdentifyRml
            .getLogicalSourceContext(mappingSource.sourceUrl, url, logicalSourceContext),
        },
      })));
    const dataFactory = action.context.getSafe(KeysInitQuery.dataFactory);
    const unionDefaultGraph = sourceContext?.get(KeysQueryOperation.unionDefaultGraph);

    return {
      querySource: {
        source: new QuerySourceRml(
          value,
          await this.optimizeViewDefinitions(constructs, dataFactory, context),
          dataFactory,
          this.mediatorQueryOperation,
        ),
        // Operations over other logical sources are evaluated in this context, so it must not hold any credentials
        context: unionDefaultGraph === undefined ?
          undefined :
          new ActionContext().set(KeysQueryOperation.unionDefaultGraph, unionDefaultGraph),
      },
    };
  }

  /**
   * Optimize the view definitions of constructs once, as one query, so that every unfolding starts from them.
   * @param constructs The constructs of a mapping.
   * @param dataFactory The factory to create terms with.
   * @param context The context to optimize in, whose query sources are left out, as identifying them calls this.
   * @return The optimized view definitions, without those that generate nothing.
   */
  private async optimizeViewDefinitions(
    constructs: Algebra.Construct[],
    dataFactory: ComunicaDataFactory,
    context: IActionContext,
  ): Promise<IViewDefinition[]> {
    const { operation } = await this.mediatorOptimizeQueryOperation.mediate({
      operation: createDistinctQuads(
        createViewDefinitionConstructs(constructs, dataFactory),
        new AlgebraFactory(dataFactory),
      ),
      context: context.delete(KeysInitQuery.querySourcesUnidentified).delete(KeysQueryOperation.querySources),
    });
    return createViewDefinitions(getOutermostConstructs(operation));
  }

  /**
   * Get the context to read a logical source of a mapping with.
   * A mapping that is a local file is trusted like the user who names it: its logical sources are read with the
   * context of its source, such as credentials, and can be local files too.
   * Any other mapping can only make this engine send that context to the origin that the mapping itself was fetched
   * from, and can not make it read local files.
   * @param sourceUrl The URL or path of the data of the logical source.
   * @param mappingUrl The URL that the mapping was fetched from.
   * @param sourceContext The context of the source of the mapping, if any.
   * @return The context of the logical source, if it needs one.
   */
  public static getLogicalSourceContext(
    sourceUrl: string,
    mappingUrl: string,
    sourceContext: IActionContext | undefined,
  ): IActionContext | undefined {
    if (mappingUrl.startsWith('file:')) {
      return sourceContext;
    }
    // URLs without a host have the origin null, which is the same as no other
    const { origin } = new URL(mappingUrl);
    const isSameOrigin = origin !== 'null' && URL.canParse(sourceUrl) && new URL(sourceUrl).origin === origin;
    return (sourceContext && isSameOrigin ? sourceContext : new ActionContext())
      .set(KeysDereference.blockFileAccess, true);
  }
}

export interface IActorQuerySourceIdentifyRmlArgs extends IActorQuerySourceIdentifyArgs<IQuerySourceUnidentifiedRml> {
  /**
   * The mediator to fetch the mapping with.
   */
  mediatorDereference: MediatorDereference;
  /**
   * The mediator to parse the mapping with, as a query in the language rml.
   */
  mediatorQueryParse: MediatorQueryParse;
  /**
   * The mediator to optimize the quads of the mapping with, once per mapping.
   */
  mediatorOptimizeQueryOperation: MediatorOptimizeQueryOperation;
  /**
   * The media type per extension, for a mapping that is fetched without a media type, such as a file.
   */
  mediaMappings: Record<string, string>;
  /**
   * The mediator to evaluate the quad patterns that are not unfolded while optimizing with.
   */
  mediatorQueryOperation: MediatorQueryOperation;
}
