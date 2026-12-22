import type {
  IActionOptimizeQueryOperation,
  IActorOptimizeQueryOperationArgs,
  IActorOptimizeQueryOperationOutput,
} from '@comunica/bus-optimize-query-operation';
import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import type { MediatorQueryOperation } from '@comunica/bus-query-operation';
import type { MediatorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import { KeysInitQuery, KeysQueryOperation, KeysQuerySourceIdentify } from '@comunica/context-entries';
import type { IActorTest, TestResult } from '@comunica/core';
import { ActionContext, passTestVoid } from '@comunica/core';
import type { IActionContext, IQuerySourceWrapper } from '@comunica/types';
import { Algebra, AlgebraFactory, algebraUtils } from '@comunica/utils-algebra';
import { getView } from '@comunica/utils-mapping';
import { assignOperationSource, getOperationSource, getSafeQuads } from '@comunica/utils-query-operation';
import { promisifyEventEmitter } from 'event-emitter-promisify';
import { RdfStore } from 'rdf-stores';
import { getRepeatedPatterns, isCovered, mapQuadReaders } from './quadReaders';

/**
 * A comunica Materialize View Sources Optimize Query Operation Actor.
 * It loads the quads of a view that a query reads repeatedly into a store, and assigns the operations that only read
 * those quads to that store. The other operations remain assigned to the view.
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

  public async run({ operation, context }: IActionOptimizeQueryOperation): Promise<IActorOptimizeQueryOperationOutput> {
    const dataFactory = context.getSafe(KeysInitQuery.dataFactory);
    const patternsPerView = getRepeatedPatterns(operation, dataFactory);
    if (patternsPerView.size === 0) {
      return { operation, context };
    }
    // Comunica applies a dataset clause to the graphs of an operation when it evaluates it, so any graph can be read
    const loadContext = algebraUtils.hasOperationType(operation, [ Algebra.Types.FROM ]) ?
      context.set(KeysQueryOperation.unionDefaultGraph, true) :
      context;
    const stores = new Map<IQuerySourceWrapper, IQuerySourceWrapper>();
    // The views are loaded one after another, so that none is still being loaded after another one has failed
    for (const [ view, patterns ] of patternsPerView) {
      stores.set(view, await this.materialize(view, patterns, loadContext));
    }
    return {
      operation: mapQuadReaders(operation, dataFactory, (reader, pattern) => {
        const view = getOperationSource(reader);
        const store = view && stores.get(view);
        if (!store || !isCovered(pattern, patternsPerView.get(view)!)) {
          return reader;
        }
        return assignOperationSource(reader, pattern.graph.termType === 'DefaultGraph' ?
          store :
          // An RDF/JS source of which the default graph is a union also gives its quads for a graph variable
            { ...store, context: store.context!.set(KeysQueryOperation.unionDefaultGraph, false) });
      }),
      context,
    };
  }

  /**
   * Load quads of a view into a store.
   * @param view The query source that is a view.
   * @param patterns The patterns of the quads.
   * @param queryContext The query context.
   * @return The store as a query source, with the context of the view.
   */
  private async materialize(
    view: IQuerySourceWrapper,
    patterns: Algebra.Pattern[],
    queryContext: IActionContext,
  ): Promise<IQuerySourceWrapper> {
    const viewContext = view.context ?? new ActionContext();
    const context = queryContext.merge(viewContext);
    const dataFactory = context.getSafe(KeysInitQuery.dataFactory);
    const algebraFactory = new AlgebraFactory(dataFactory);
    // If the default graph is the union of all graphs, all are loaded for it, with each quad in its own graph
    const defaultGraphs = context.get(KeysQueryOperation.unionDefaultGraph) ?
        [ dataFactory.defaultGraph(), dataFactory.variable('graph') ] :
        [ dataFactory.defaultGraph() ];
    const unfoldContext = context.delete(KeysQueryOperation.unionDefaultGraph);
    const operation = algebraFactory.createUnion(patterns
      .flatMap(({ subject, predicate, object, graph: patternGraph }) =>
        (patternGraph.termType === 'DefaultGraph' ? defaultGraphs : [ patternGraph ])
          .map(graph => algebraFactory.createPattern(subject, predicate, object, graph)))
      .map(pattern => algebraFactory
        .createConstruct(getView(view.source)!.unfoldPattern(pattern, unfoldContext), [ pattern ])));

    const { quadStream } = getSafeQuads(await this.mediatorQueryOperation.mediate({
      operation,
      // The operation is a query of its own, for the actors that read what a query plans
      context: context.set(KeysInitQuery.query, operation).delete(KeysInitQuery.physicalQueryPlanLogger),
    }));
    // Nothing else stops reading the sources of the view after an error
    quadStream.on('error', () => quadStream.destroy());
    const store = hideOrder(RdfStore.createOrdered());
    await promisifyEventEmitter(store.import(quadStream));
    // Comunica 5.6.1 removes the links of a path that have no quads in the default graph, even if the path is in
    // another graph, but none of a source that it traverses
    const sourceContext = viewContext.set(KeysQuerySourceIdentify.traverse, true);
    const { querySource } = await this.mediatorQuerySourceIdentify
      .mediate({ querySourceUnidentified: { type: 'rdfjs', value: store, context: sourceContext }, context });
    return querySource;
  }
}

/**
 * Keep a store from telling the order of its bindings. An ordered store is used for its memory only, as Comunica 5.6.1
 * loses solutions of paths over ordered bindings, and never ends a UNION with a merge join over them.
 * @param store An ordered store.
 * @return The same store.
 */
function hideOrder(store: RdfStore): RdfStore {
  const matchBindings = store.matchBindings.bind(store);
  store.matchBindings = (...pattern) => Object.assign(matchBindings(...pattern), { resultOrder: undefined });
  return store;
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
