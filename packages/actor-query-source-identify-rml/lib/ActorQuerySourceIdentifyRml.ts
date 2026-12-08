import { identifyMappingSources } from '@comunica/actor-query-source-identify-logical-source';
import type { MediatorDereferenceRdf } from '@comunica/bus-dereference-rdf';
import type { MediatorQueryOperation } from '@comunica/bus-query-operation';
import type {
  IActionQuerySourceIdentify,
  IActorQuerySourceIdentifyArgs,
  IActorQuerySourceIdentifyOutput,
  MediatorQuerySourceIdentify,
} from '@comunica/bus-query-source-identify';
import { ActorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import { KeysDereference, KeysInitQuery } from '@comunica/context-entries';
import type { IActorTest, TestResult } from '@comunica/core';
import { ActionContext, failTest, passTestVoidWithSideData } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import { KeysQueryParseMapping, RmlMappingTranslator } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import arrayifyStream from 'arrayify-stream';
import { QuerySourceRml } from './QuerySourceRml';
import type { IQuerySourceUnidentifiedRml } from './QuerySourceUnidentifiedRml';
import { isQuerySourceUnidentifiedRml, QUERY_SOURCE_TYPE_RML } from './QuerySourceUnidentifiedRml';

/**
 * A comunica RML Query Source Identify Actor.
 * It identifies an RML mapping as a view with the quads that the mapping generates.
 */
export class ActorQuerySourceIdentifyRml extends ActorQuerySourceIdentify<IQuerySourceUnidentifiedRml> {
  public readonly mediatorDereferenceRdf: MediatorDereferenceRdf;
  public readonly mediatorQuerySourceIdentify: MediatorQuerySourceIdentify;
  public readonly mediatorQueryOperation: MediatorQueryOperation;
  private readonly mappingTranslator = new RmlMappingTranslator();

  public constructor(args: IActorQuerySourceIdentifyRmlArgs) {
    super(args);
    this.mediatorDereferenceRdf = args.mediatorDereferenceRdf;
    this.mediatorQuerySourceIdentify = args.mediatorQuerySourceIdentify;
    this.mediatorQueryOperation = args.mediatorQueryOperation;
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
    const { data, url } = await this.mediatorDereferenceRdf.mediate({ url: value, context });
    const mappingQuads: RDF.Quad[] = await arrayifyStream(data);

    // Without a base IRI of its own, the mapping has the default one of RML-Core, and not that of the query
    context = baseIRI === undefined ?
      context.delete(KeysInitQuery.baseIRI) :
      context.set(KeysInitQuery.baseIRI, baseIRI);
    context = context
      .set(KeysQueryParseMapping.mappingDirectory, new URL('.', url).href)
      .set(KeysQueryParseMapping.blankNodeScope, blankNodeScope ?? url);
    const constructs = await identifyMappingSources(
      this.mappingTranslator.translateConstructs(mappingQuads, context),
      this.mediatorQuerySourceIdentify,
      context,
      sourceUrl => ActorQuerySourceIdentifyRml.getLogicalSourceContext(sourceUrl, url, sourceContext),
    );

    return {
      querySource: {
        source: new QuerySourceRml(
          value,
          constructs,
          action.context.getSafe(KeysInitQuery.dataFactory),
          this.mediatorQueryOperation,
        ),
        context: sourceContext,
      },
    };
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
   * The mediator to fetch and parse the mapping with.
   */
  mediatorDereferenceRdf: MediatorDereferenceRdf;
  /**
   * The mediator to identify the logical sources of the mapping with.
   */
  mediatorQuerySourceIdentify: MediatorQuerySourceIdentify;
  /**
   * The mediator to evaluate the quad patterns that are not unfolded while optimizing with.
   */
  mediatorQueryOperation: MediatorQueryOperation;
}
