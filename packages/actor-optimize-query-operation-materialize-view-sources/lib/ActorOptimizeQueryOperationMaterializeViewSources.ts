import { ActorQueryOperationFromQuad } from '@comunica/actor-query-operation-from-quad';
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
import type { IActionContext, IQuerySourceWrapper } from '@comunica/types';
import { Algebra, AlgebraFactory, algebraUtils } from '@comunica/utils-algebra';
import { getView } from '@comunica/utils-mapping';
import { assignOperationSource, getOperationSource, getSafeQuads } from '@comunica/utils-query-operation';
import { promisifyEventEmitter } from 'event-emitter-promisify';
import { RdfStore } from 'rdf-stores';
import { getReadGraphs, getRepeatedPatterns, isCovered, mapQuadReaders } from './quadReaders';

/**
 * A comunica Materialize View Sources Optimize Query Operation Actor.
 * It loads the quads of a view that a query reads repeatedly into a store, and assigns the operations that only read
 * those quads to that store. The other operations remain assigned to the view, over the graphs of the dataset clause.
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
    if (!context.get(KeysQueryOperation.querySources)?.some(({ source }) => getView(source))) {
      return { operation: action.operation, context };
    }
    const dataFactory = context.getSafe(KeysInitQuery.dataFactory);
    const algebraFactory = new AlgebraFactory(dataFactory);
    // Unfolded and loaded quads have to come from the graphs of the dataset
    // TODO: remove this once Comunica applies dataset clauses before it optimizes, instead of when it evaluates them:
    // https://github.com/comunica/comunica/issues/1643
    let operation = algebraUtils.mapOperation(action.operation, {
      [Algebra.Types.FROM]: { transform: from => ActorQueryOperationFromQuad.createOperation(algebraFactory, from) },
    });
    // The views are loaded one after another, so that none is still being loaded after another one has failed
    for (const [ view, patterns ] of getRepeatedPatterns(operation, context)) {
      const store = await this.materialize(view, patterns, context);
      // An RDF/JS source of which the default graph is a union also gives its quads for a graph variable
      const namedGraphStore =
        { ...store, context: store.context!.set(KeysQueryOperation.unionDefaultGraph, false) };
      operation = mapQuadReaders(operation, dataFactory, (reader, pattern) =>
        getOperationSource(reader) === view &&
        getReadGraphs(pattern.graph, view, context).every(graph => isCovered({ ...pattern, graph }, patterns)) ?
          assignOperationSource(reader, pattern.graph.termType === 'DefaultGraph' ? store : namedGraphStore) :
          reader);
    }
    return { operation, context };
  }

  /**
   * Load quads of a view into a store.
   * @param view The query source that is a view.
   * @param patterns The patterns of the quads.
   * @param context The query context.
   * @return The store as a query source, with the context of the view.
   */
  private async materialize(
    view: IQuerySourceWrapper,
    patterns: Algebra.Pattern[],
    context: IActionContext,
  ): Promise<IQuerySourceWrapper> {
    const algebraFactory = new AlgebraFactory(context.getSafe(KeysInitQuery.dataFactory));
    // Each pattern only matches the quads of its own graph
    const unfoldContext = context.delete(KeysQueryOperation.unionDefaultGraph);
    const operation = algebraFactory.createUnion(patterns.map(pattern => algebraFactory
      .createConstruct(getView(view.source)!.unfoldPattern(pattern, unfoldContext), [ pattern ])));

    const { quadStream } = getSafeQuads(await this.mediatorQueryOperation.mediate({
      operation,
      // The operation is a query of its own, for the actors that read what a query plans
      context: context.set(KeysInitQuery.query, operation).delete(KeysInitQuery.physicalQueryPlanLogger),
    }));
    const store = RdfStore.createOrdered();
    const imported = promisifyEventEmitter(store.import(quadStream));
    const abortSignal = context.get(KeysHttp.httpAbortSignal);
    const abort = (): void => quadStream.destroy(abortSignal!.reason);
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
    const { querySource } = await this.mediatorQuerySourceIdentify.mediate({
      querySourceUnidentified: { type: 'rdfjs', value: store, context: view.context ?? new ActionContext() },
      context,
    });
    return querySource;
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
