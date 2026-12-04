import type {
  IActionOptimizeQueryOperation,
  IActorOptimizeQueryOperationArgs,
  IActorOptimizeQueryOperationOutput,
} from '@comunica/bus-optimize-query-operation';
import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import { KeysQueryOperation } from '@comunica/context-entries';
import type { IActorTest, TestResult } from '@comunica/core';
import { passTestVoid } from '@comunica/core';
import { Algebra, algebraUtils } from '@comunica/utils-algebra';
import { getQuerySourceView } from '@comunica/utils-mapping';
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
    // The sources are only identified after all optimization actors are tested, so this can not test for views
    return passTestVoid();
  }

  public async run(action: IActionOptimizeQueryOperation): Promise<IActorOptimizeQueryOperationOutput> {
    const querySources = action.context.get(KeysQueryOperation.querySources) ?? [];
    if (!querySources.some(({ source }) => getQuerySourceView(source))) {
      return { operation: action.operation, context: action.context };
    }
    const operation = algebraUtils.mapOperation(action.operation, {
      [Algebra.Types.PATTERN]: {
        preVisitor: () => ({ continue: false }),
        transform: pattern => getQuerySourceView(getOperationSource(pattern)?.source)
          ?.unfoldPattern(pattern, action.context) ?? pattern,
      },
    });
    return { operation, context: action.context };
  }
}
