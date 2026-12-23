import { ActorQueryOperationFromQuad } from '@comunica/actor-query-operation-from-quad';
import type {
  IActionOptimizeQueryOperation,
  IActorOptimizeQueryOperationArgs,
  IActorOptimizeQueryOperationOutput,
} from '@comunica/bus-optimize-query-operation';
import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import { KeysInitQuery, KeysQueryOperation } from '@comunica/context-entries';
import type { IActorTest, TestResult } from '@comunica/core';
import { ActionContext, passTestVoid } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import { Algebra, AlgebraFactory, algebraUtils } from '@comunica/utils-algebra';
import { getView, leaveExistencePatterns } from '@comunica/utils-mapping';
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
    return { operation: this.unfoldPatterns(action.operation, action.context), context: action.context };
  }

  /**
   * Unfold the patterns that are assigned to a view.
   * @param operation An operation.
   * @param context The query context.
   * @param dataset The dataset clause above the operation, if any.
   * @return A copy of the operation with the unfolded patterns.
   */
  protected unfoldPatterns(
    operation: Algebra.Operation,
    context: IActionContext,
    dataset?: Algebra.From,
  ): Algebra.Operation {
    const algebraFactory = new AlgebraFactory(context.getSafe(KeysInitQuery.dataFactory));
    return algebraUtils.mapOperation(operation, {
      // Comunica substitutes a solution into the patterns of an EXISTS, but not into the variables that the operations
      // of a view bind, so these patterns are only unfolded after that
      [Algebra.Types.EXPRESSION]: leaveExistencePatterns,
      [Algebra.Types.FROM]: {
        preVisitor: () => ({ continue: false }),
        transform: from => ({ ...from, input: this.unfoldPatterns(from.input, context, from) }),
      },
      [Algebra.Types.PATTERN]: {
        preVisitor: () => ({ continue: false }),
        transform: (pattern) => {
          const source = getOperationSource(pattern);
          const view = getView(source?.source);
          if (!view) {
            return pattern;
          }
          const unfold = { transform: (graphPattern: Algebra.Pattern) =>
            view.unfoldPattern(graphPattern, context.merge(source!.context ?? new ActionContext())) };
          // Comunica only applies a dataset clause to patterns when it evaluates it, and none are left then
          return algebraUtils.mapOperation(dataset ?
            ActorQueryOperationFromQuad
              .createOperation(algebraFactory, algebraFactory.createFrom(pattern, dataset.default, dataset.named)) :
            pattern, { [Algebra.Types.PATTERN]: unfold });
        },
      },
      // A BGP only holds patterns, so one with an unfolded pattern becomes the join of its operations
      [Algebra.Types.BGP]: {
        transform: bgp => bgp.patterns.every(pattern => pattern.type === Algebra.Types.PATTERN) ?
          bgp :
          algebraFactory.createJoin(bgp.patterns),
      },
    });
  }
}
