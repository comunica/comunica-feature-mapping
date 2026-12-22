import type {
  IActionOptimizeQueryOperation,
  IActorOptimizeQueryOperationArgs,
  IActorOptimizeQueryOperationOutput,
} from '@comunica/bus-optimize-query-operation';
import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import type { MediatorQueryOperation } from '@comunica/bus-query-operation';
import type { MediatorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import { KeysInitQuery, KeysQueryOperation } from '@comunica/context-entries';
import type { IActorTest, TestResult } from '@comunica/core';
import { passTestVoid } from '@comunica/core';
import type { IActionContext, IQuerySourceWrapper } from '@comunica/types';
import { Algebra, AlgebraFactory, algebraUtils } from '@comunica/utils-algebra';
import type { IQuerySourceView } from '@comunica/utils-mapping';
import { getOperationView } from '@comunica/utils-mapping';
import { assignOperationSource, getSafeQuads } from '@comunica/utils-query-operation';
import type * as RDF from '@rdfjs/types';
import { RdfStore } from 'rdf-stores';
import { QuerySourceUnordered } from './QuerySourceUnordered';
import { getRepeatedPredicates, includesPredicate } from './repeatedPredicates';

/**
 * A comunica Materialize View Sources Optimize Query Operation Actor.
 * It loads the quads of a view that a query reads repeatedly into a store, and assigns the operations that read them
 * to that store. The other operations remain assigned to the view.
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
    const predicatesPerView = getRepeatedPredicates(operation, context.getSafe(KeysInitQuery.dataFactory));
    if (predicatesPerView.size === 0) {
      return { operation, context };
    }
    const storePerView = new Map(await Promise.all([ ...predicatesPerView ]
      .map(async([ view, predicates ]) => <const> [ view, await this.materialize(view, predicates, context) ])));

    const assignToStore = <T extends Algebra.Operation>(reader: T, predicate?: RDF.Term): T => {
      const view = getOperationView(reader);
      const predicates = view && predicatesPerView.get(view);
      if (!predicates || !includesPredicate(predicates, predicate)) {
        return reader;
      }
      const store = storePerView.get(view)!;
      return assignOperationSource(reader, reader.type === Algebra.Types.PATTERN ? store.ordered : store.unordered);
    };
    return {
      operation: algebraUtils.mapOperation(operation, {
        [Algebra.Types.PATTERN]: {
          preVisitor: () => ({ continue: false }),
          transform: pattern => assignToStore(pattern, pattern.predicate),
        },
        [Algebra.Types.LINK]: { transform: link => assignToStore(link, link.iri) },
        [Algebra.Types.NPS]: { transform: nps => assignToStore(nps) },
      }),
      context,
    };
  }

  /**
   * Load quads of a view into a store.
   * @param view The view.
   * @param predicates The predicates of the quads, of which a variable stands for all of them.
   * @param context The query context.
   * @return The store as a query source, which tells the order of its bindings or not.
   */
  private async materialize(
    view: IQuerySourceView,
    predicates: RDF.Term[],
    context: IActionContext,
  ): Promise<{ ordered: IQuerySourceWrapper; unordered: IQuerySourceWrapper }> {
    const dataFactory = context.getSafe(KeysInitQuery.dataFactory);
    const algebraFactory = new AlgebraFactory(dataFactory);
    const [ subject, object, graph ] = [ 'subject', 'object', 'graph' ].map(name => dataFactory.variable(name));
    // A graph variable does not match the default graph
    const patterns = [ dataFactory.defaultGraph(), graph ].flatMap(patternGraph => predicates
      .map(predicate => algebraFactory.createPattern(subject, predicate, object, patternGraph)));
    // Each quad goes in its own graph, also if the query sees the graphs as one
    const unfoldContext = context.delete(KeysQueryOperation.unionDefaultGraph);
    const operation = algebraFactory.createUnion(patterns
      .map(pattern => algebraFactory.createConstruct(view.unfoldPattern(pattern, unfoldContext), [ pattern ])));

    const { quadStream } = getSafeQuads(await this.mediatorQueryOperation.mediate({
      operation,
      // The operation is a query of its own, for the actors that read what a query plans
      context: context.set(KeysInitQuery.query, operation).delete(KeysInitQuery.physicalQueryPlanLogger),
    }));
    const store = RdfStore.createOrdered();
    await new Promise((resolve, reject) => {
      store.import(quadStream).on('end', resolve).on('error', reject);
    });
    const { querySource } = await this.mediatorQuerySourceIdentify
      .mediate({ querySourceUnidentified: { type: 'rdfjs', value: store }, context });
    return { ordered: querySource, unordered: { ...querySource, source: new QuerySourceUnordered(querySource.source) }};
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
