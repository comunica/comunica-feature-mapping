import { RmlMappingTranslator } from '@comunica/actor-query-parse-rml';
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
import { failTest, passTestVoid } from '@comunica/core';
import { Algebra, defaultNodePreVisitor, algebraUtils } from '@comunica/utils-algebra';
import { KeysQueryParseMapping } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import arrayifyStream from 'arrayify-stream';
import { QuerySourceRml } from './QuerySourceRml';
import type { IQuerySourceUnidentifiedRml } from './QuerySourceUnidentifiedRml';
import { QUERY_SOURCE_TYPE_RML } from './QuerySourceUnidentifiedRml';

/**
 * A comunica RML Query Source Identify Actor.
 * It identifies an RML mapping as a view with the quads that the mapping generates.
 */
export class ActorQuerySourceIdentifyRml extends ActorQuerySourceIdentify {
  public readonly mediatorDereferenceRdf: MediatorDereferenceRdf;
  public readonly mediatorQuerySourceIdentify: MediatorQuerySourceIdentify;
  public readonly mediatorQueryOperation: MediatorQueryOperation;
  private readonly mappingTranslator: RmlMappingTranslator;

  public constructor(args: IActorQuerySourceIdentifyRmlArgs) {
    super(args);
    this.mediatorDereferenceRdf = args.mediatorDereferenceRdf;
    this.mediatorQuerySourceIdentify = args.mediatorQuerySourceIdentify;
    this.mediatorQueryOperation = args.mediatorQueryOperation;
    this.mappingTranslator = new RmlMappingTranslator(args.mediatorQuerySourceIdentify);
  }

  public async test(action: IActionQuerySourceIdentify): Promise<TestResult<IActorTest>> {
    const { type, value } = action.querySourceUnidentified;
    if (type !== QUERY_SOURCE_TYPE_RML || typeof value !== 'string') {
      return failTest(`${this.name} requires a query source of type rml with the URL of a mapping as value.`);
    }
    return passTestVoid();
  }

  public async run(action: IActionQuerySourceIdentify): Promise<IActorQuerySourceIdentifyOutput> {
    const { value, baseIRI, blankNodeScope, asVirtualBag, context: sourceContext } =
      <IQuerySourceUnidentifiedRml> action.querySourceUnidentified;
    // The context of the source can hold what is needed to fetch the mapping, such as credentials
    let context = sourceContext ? action.context.merge(sourceContext) : action.context;
    const { data, url } = await this.mediatorDereferenceRdf.mediate({ url: value, context });
    const mappingQuads: RDF.Quad[] = await arrayifyStream(data);

    context = context
      .set(KeysQueryParseMapping.mappingDirectory, new URL('.', url).href)
      .set(KeysQueryParseMapping.blankNodeScope, blankNodeScope ?? url);
    // A mapping that is fetched from elsewhere can not make this engine read local files
    if (/^https?:/u.test(url)) {
      context = context.set(KeysDereference.blockFileAccess, true);
    }
    const operation = await this.mappingTranslator.translate(mappingQuads, baseIRI ?? url, context);

    const go = { preVisitor: () => ({ continue: true }) };
    // The quads of the view are those of all construct operations of the mapping.
    // We know they could be contained in a top level collection of distinct/ UNION
    const viewDefinitions: Algebra.Construct[] = [];
    algebraUtils.visitOperation(operation, defaultNodePreVisitor(() => ({ continue: false }), {
      [Algebra.Types.CONSTRUCT]: { ...stop, visitor: construct => viewDefinitions.push(construct) },
      [Algebra.Types.UNION]: go,
      [Algebra.Types.DISTINCT]: go,
    }));

    return {
      querySource: {
        source: new QuerySourceRml(
          value,
          viewDefinitions,
          asVirtualBag ?? false,
          action.context.getSafe(KeysInitQuery.dataFactory),
          this.mediatorQueryOperation,
        ),
        context: sourceContext,
      },
    };
  }
}

export interface IActorQuerySourceIdentifyRmlArgs extends IActorQuerySourceIdentifyArgs {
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
