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
import type { IQuerySourceWrapper } from '@comunica/types';
import { Algebra, algebraUtils } from '@comunica/utils-algebra';
import type { IQuerySourceView } from '@comunica/utils-mapping';
import { isQuerySourceView } from '@comunica/utils-mapping';
import { assignOperationSource, getOperationSource } from '@comunica/utils-query-operation';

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
    const stopAtOperation = (): { continue: boolean } => ({ continue: false });
    // The links of property paths become patterns when they are evaluated, which are unfolded then.
    // They are assigned to the view itself, so that all its blank nodes are those of unfolded patterns.
    const assignViewWithoutSkolemization = {
      preVisitor: stopAtOperation,
      transform: <O extends Algebra.Operation>(operation: O): O => {
        const viewSource = ActorOptimizeQueryOperationUnfoldViewSources.getViewSourceWithoutSkolemization(operation);
        return viewSource ? assignOperationSource(operation, viewSource) : operation;
      },
    };

    const operation = algebraUtils.mapOperation(action.operation, {
      [Algebra.Types.PATTERN]: {
        preVisitor: stopAtOperation,
        transform: pattern => ActorOptimizeQueryOperationUnfoldViewSources.getViewSourceWithoutSkolemization(pattern)
          ?.source.unfoldPattern(pattern, action.context) ?? pattern,
      },
      [Algebra.Types.LINK]: assignViewWithoutSkolemization,
      [Algebra.Types.NPS]: assignViewWithoutSkolemization,
    });
    return { operation, context: action.context };
  }

  /**
   * Get the view that an operation is assigned to, instead of the source that skolemizes the blank nodes of that view.
   * @param operation An operation.
   * @return The view and the context of the source of the operation, or undefined if that is no view.
   */
  public static getViewSourceWithoutSkolemization(
    operation: Algebra.Operation,
  ): IQuerySourceWrapper<IQuerySourceView> | undefined {
    const querySource = getOperationSource(operation);
    // A view scopes its blank nodes itself, and generates the same one for the same value in every operation.
    // Skolemization is therefore not needed, and would tell the blank nodes of unfolded patterns apart from others.
    const source = querySource?.source instanceof QuerySourceSkolemized ?
      querySource.source.innerSource :
      querySource?.source;
    return source && isQuerySourceView(source) ? { source, context: querySource!.context } : undefined;
  }
}
