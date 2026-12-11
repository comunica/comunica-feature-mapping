import {
  QuerySourceSkolemized,
} from '@comunica/actor-optimize-query-operation-query-source-skolemize';
import type {
  IActionOptimizeQueryOperation,
  IActorOptimizeQueryOperationArgs,
  IActorOptimizeQueryOperationOutput,
} from '@comunica/bus-optimize-query-operation';
import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import { KeysInitQuery, KeysQueryOperation } from '@comunica/context-entries';
import type { IActorTest, TestResult } from '@comunica/core';
import { passTestVoid } from '@comunica/core';
import type { IQuerySource } from '@comunica/types';
import { Algebra, AlgebraFactory, algebraUtils } from '@comunica/utils-algebra';
import type { IQuerySourceView } from '@comunica/utils-mapping';
import { isQuerySourceView } from '@comunica/utils-mapping';
import { getOperationSource } from '@comunica/utils-query-operation';

/**
 * A comunica Unfold View Sources Optimize Query Operation Actor.
 * It replaces the quad patterns that are assigned to a view by the operations that define the quads of the view,
 * so that the following optimizations and the query planning see through the view. A BGP with such a pattern becomes a
 * join.
 */
export class ActorOptimizeQueryOperationUnfoldViewSources extends ActorOptimizeQueryOperation {
  public constructor(args: IActorOptimizeQueryOperationArgs) {
    super(args);
  }

  public async test(_action: IActionOptimizeQueryOperation): Promise<TestResult<IActorTest>> {
    // The sources are only identified after all optimization actors are tested, so this can not test for views
    return passTestVoid();
  }

  public async run(action: IActionOptimizeQueryOperation): Promise<IActorOptimizeQueryOperationOutput> {
    const querySources = action.context.get(KeysQueryOperation.querySources) ?? [];
    if (!querySources.some(({ source }) => getView(source))) {
      return { operation: action.operation, context: action.context };
    }
    const algebraFactory = new AlgebraFactory(action.context.getSafe(KeysInitQuery.dataFactory));
    const operation = algebraUtils.mapOperation(action.operation, {
      [Algebra.Types.PATTERN]: {
        preVisitor: () => ({ continue: false }),
        transform: pattern => getView(getOperationSource(pattern)?.source)?.unfoldPattern(pattern, action.context) ??
          pattern,
      },
      // A BGP only holds patterns, so one with an unfolded pattern becomes the join of its operations
      [Algebra.Types.BGP]: {
        transform: bgp => bgp.patterns.every(pattern => pattern.type === Algebra.Types.PATTERN) ?
          bgp :
          algebraFactory.createJoin(bgp.patterns),
      },
    });
    return { operation, context: action.context };
  }
}

/**
 * Get the view that a query source is.
 * @param source A query source, or undefined.
 * @return The view, or undefined if the source is none.
 */
function getView(source: IQuerySource | undefined): IQuerySourceView | undefined {
  // All sources are wrapped to skolemize their blank nodes, also those that have none to skolemize
  const innerSource = source instanceof QuerySourceSkolemized ? source.innerSource : source;
  return innerSource && isQuerySourceView(innerSource) ? innerSource : undefined;
}
