import type {
  IActionOptimizeQueryOperation,
  IActorOptimizeQueryOperationArgs,
  IActorOptimizeQueryOperationOutput,
} from '@comunica/bus-optimize-query-operation';
import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import type { MediatorQueryOperation } from '@comunica/bus-query-operation';
import type { MediatorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import { KeysHttp, KeysInitQuery, KeysQueryOperation } from '@comunica/context-entries';
import type { IActorTest, TestResult } from '@comunica/core';
import { ActionContext, passTestVoid } from '@comunica/core';
import type { IActionContext, IQuerySource } from '@comunica/types';
import { Algebra, AlgebraFactory, algebraUtils } from '@comunica/utils-algebra';
import type { IQuerySourceView } from '@comunica/utils-mapping';
import { getView } from '@comunica/utils-mapping';
import { assignOperationSource, getOperationSource, getSafeQuads } from '@comunica/utils-query-operation';
import { promisifyEventEmitter } from 'event-emitter-promisify';
import { RdfStore } from 'rdf-stores';
import { getRepeatedPatterns, isCovered, mapQuadReaders } from './quadReaders';
import { QuerySourceMaterializedView } from './QuerySourceMaterializedView';

/**
 * A comunica Materialize View Sources Optimize Query Operation Actor.
 * It assigns the operations of a query that read quads of a view repeatedly to a store, and also the others that only
 * read those quads. The store loads them once the query reads it.
 */
export class ActorOptimizeQueryOperationMaterializeViewSources extends ActorOptimizeQueryOperation {
  public readonly mediatorQueryOperation: MediatorQueryOperation;
  public readonly mediatorQuerySourceIdentify: MediatorQuerySourceIdentify;

  public constructor(args: IActorOptimizeQueryOperationMaterializeViewSourcesArgs) {
    super(args);
    this.mediatorQueryOperation = args.mediatorQueryOperation;
    this.mediatorQuerySourceIdentify = args.mediatorQuerySourceIdentify;
  }

  public async test(_action: IActionOptimizeQueryOperation): Promise<TestResult<IActorTest>> {
    // The sources are only identified after all optimization actors are tested, so this can not test for views
    return passTestVoid();
  }

  public async run(action: IActionOptimizeQueryOperation): Promise<IActorOptimizeQueryOperationOutput> {
    const { context } = action;
    let { operation } = action;
    const querySources = context.get(KeysQueryOperation.querySources) ?? [];
    // TODO: also handle dataset clauses, and a default graph that is the union of all graphs. These change the graphs
    // that are read, which https://github.com/comunica/comunica/pull/2119 has to settle first
    const changesGraphs = context.get(KeysQueryOperation.unionDefaultGraph) === true ||
      algebraUtils.hasOperationType(operation, [ Algebra.Types.FROM ]);
    if (changesGraphs || !querySources.some(({ source }) => getView(source))) {
      return { operation, context };
    }
    const dataFactory = context.getSafe(KeysInitQuery.dataFactory);
    for (const [ view, patterns ] of getRepeatedPatterns(operation, dataFactory)) {
      const store = await this.createStore(view.source, patterns, context);
      operation = mapQuadReaders(operation, dataFactory, (reader, pattern) =>
        getOperationSource(reader) === view && isCovered(pattern, patterns) ?
          assignOperationSource(reader, { source: store }) :
          reader);
    }
    return { operation, context };
  }

  /**
   * Create a store with quads of a view, which are only loaded once the query reads the store.
   * @param viewSource The query source that is the view.
   * @param patterns The patterns of the quads.
   * @param context The query context.
   * @return The store as a query source.
   */
  protected async createStore(
    viewSource: IQuerySource,
    patterns: Algebra.Pattern[],
    context: IActionContext,
  ): Promise<QuerySourceMaterializedView> {
    const store = RdfStore.createOrdered();
    const { querySource } = await this.mediatorQuerySourceIdentify
      .mediate({ querySourceUnidentified: { type: 'rdfjs', value: store, context: new ActionContext() }, context });
    return new QuerySourceMaterializedView(
      getView(viewSource)!.toString(),
      querySource.source,
      () => this.loadStore(store, getView(viewSource)!, patterns, context),
    );
  }

  /**
   * Load quads of a view into a store.
   * @param store The store.
   * @param view The view.
   * @param patterns The patterns of the quads.
   * @param context The query context.
   */
  protected async loadStore(
    store: RdfStore,
    view: IQuerySourceView,
    patterns: Algebra.Pattern[],
    context: IActionContext,
  ): Promise<void> {
    const algebraFactory = new AlgebraFactory(context.getSafe(KeysInitQuery.dataFactory));
    const operation = algebraFactory.createUnion(patterns.map(pattern =>
      algebraFactory.createConstruct(view.unfoldPattern(pattern, context), [ pattern ])));
    const { quadStream } = getSafeQuads(await this.mediatorQueryOperation.mediate({
      operation,
      // The operation is a query of its own, for the actors that read what a query plans
      context: context.set(KeysInitQuery.query, operation).delete(KeysInitQuery.physicalQueryPlanLogger),
    }));
    const imported = promisifyEventEmitter(store.import(quadStream));
    const abortSignal = context.get(KeysHttp.httpAbortSignal);
    // Without an error, a destroyed stream emits nothing, and any value can be the reason of an abort

    const abort = (): void => quadStream.destroy(<Error> abortSignal!.reason || new Error('The query was aborted'));
    if (abortSignal?.aborted) {
      abort();
    }
    abortSignal?.addEventListener('abort', abort);
    try {
      await imported;
    } finally {
      abortSignal?.removeEventListener('abort', abort);
      // Nothing else stops reading the sources of the view after an error
      quadStream.destroy();
    }
  }
}

export interface IActorOptimizeQueryOperationMaterializeViewSourcesArgs extends IActorOptimizeQueryOperationArgs {
  /**
   * The mediator to evaluate the operations that generate the quads of a view with.
   */
  mediatorQueryOperation: MediatorQueryOperation;
  /**
   * The mediator to identify the store as a query source with.
   */
  mediatorQuerySourceIdentify: MediatorQuerySourceIdentify;
}
