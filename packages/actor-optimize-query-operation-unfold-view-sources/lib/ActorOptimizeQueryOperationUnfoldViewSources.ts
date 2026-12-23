import type {
  IActionOptimizeQueryOperation,
  IActorOptimizeQueryOperationArgs,
  IActorOptimizeQueryOperationOutput,
} from '@comunica/bus-optimize-query-operation';
import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import { KeysInitQuery, KeysQueryOperation } from '@comunica/context-entries';
import type { IActorTest, TestResult } from '@comunica/core';
import { ActionContext, passTestVoid } from '@comunica/core';
import { Algebra, AlgebraFactory, algebraUtils } from '@comunica/utils-algebra';
import { getOperationView, getView, leaveExistencePatterns } from '@comunica/utils-mapping';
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
      // Comunica substitutes a solution into the patterns of an EXISTS, but not into the variables that the operations
      // of a view bind, so these patterns are only unfolded after that
      [Algebra.Types.EXPRESSION]: leaveExistencePatterns,
      [Algebra.Types.PATTERN]: {
        preVisitor: () => ({ continue: false }),
        transform: (pattern) => {
          const context = action.context.merge(getOperationSource(pattern)?.context ?? new ActionContext());
          return getOperationView(pattern)?.unfoldPattern(pattern, context) ?? pattern;
        },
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
