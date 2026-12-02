import {
  QuerySourceSkolemized,
} from '@comunica/actor-optimize-query-operation-query-source-skolemize';
import type {
  IActionOptimizeQueryOperation,
  IActorOptimizeQueryOperationArgs,
  IActorOptimizeQueryOperationOutput,
} from '@comunica/bus-optimize-query-operation';
import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import type { IActorTest, TestResult } from '@comunica/core';
import { passTestVoid } from '@comunica/core';
import { Algebra, algebraUtils } from '@comunica/utils-algebra';
import type { IQuerySourceView } from '@comunica/utils-mapping';
import { isQuerySourceView } from '@comunica/utils-mapping';
import { getOperationSource } from '@comunica/utils-query-operation';

/**
 * A comunica Unfold View Sources Optimize Query Operation Actor.
 * It replaces the quad patterns that are assigned to a view by the operations that define the quads of the view,
 * so that the following optimizations and the query planning see through the view.
 */
export class ActorOptimizeQueryOperationUnfoldViewSources extends ActorOptimizeQueryOperation {
  public constructor(args: IActorOptimizeQueryOperationArgs) {
    super(args);
  }

  public async test(_action: IActionOptimizeQueryOperation): Promise<TestResult<IActorTest>> {
    // The sources are only assigned after all optimization actors are tested, so this can not test for views
    return passTestVoid();
  }

  public async run(action: IActionOptimizeQueryOperation): Promise<IActorOptimizeQueryOperationOutput> {
    const operation = algebraUtils.mapOperation(action.operation, {
      [Algebra.Types.PATTERN]: {
        preVisitor: () => ({ continue: false }),
        transform: pattern => ActorOptimizeQueryOperationUnfoldViewSources.getViewSource(pattern)
          ?.unfoldPattern(pattern, action.context) ?? pattern,
      },
    });
    return { operation, context: action.context };
  }

  /**
   * Get the view that an operation is assigned to.
   * @param operation An operation.
   * @return The view, or undefined if the source of the operation is none.
   */
  public static getViewSource(operation: Algebra.Operation): IQuerySourceView | undefined {
    const source = getOperationSource(operation)?.source;
    // All sources are wrapped to skolemize their blank nodes, also those that have none to skolemize
    const innerSource = source instanceof QuerySourceSkolemized ? source.innerSource : source;
    return innerSource && isQuerySourceView(innerSource) ? innerSource : undefined;
  }
}
