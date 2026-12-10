import type {
  IActionOptimizeQueryOperation,
  IActorOptimizeQueryOperationArgs,
  IActorOptimizeQueryOperationOutput,
} from '@comunica/bus-optimize-query-operation';
import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import { KeysInitQuery } from '@comunica/context-entries';
import type { IActorTest, TestResult } from '@comunica/core';
import { passTestVoid } from '@comunica/core';
import { AlgebraFactory, algebraUtils } from '@comunica/utils-algebra';
import { createTransformationContext } from '@comunica/utils-mapping';
import { Algebra } from '@traqula/algebra-transformations-1-2';
import { pullUpExtends } from './pullUpExtends';

/**
 * A comunica Pull Up Extends Optimize Query Operation Actor.
 * It floats every BIND as high as the plan allows, and deletes the ones nothing above reads.
 */
export class ActorOptimizeQueryOperationPullUpExtends extends ActorOptimizeQueryOperation {
  public constructor(args: IActorOptimizeQueryOperationArgs) {
    super(args);
  }

  public async test(_action: IActionOptimizeQueryOperation): Promise<TestResult<IActorTest>> {
    return passTestVoid();
  }

  public async run(action: IActionOptimizeQueryOperation): Promise<IActorOptimizeQueryOperationOutput> {
    // Only binds move, and only an ORDER BY over constants changes without them.
    if (!algebraUtils.hasOperationType(action.operation, [ Algebra.Types.EXTEND, Algebra.Types.ORDER_BY ])) {
      return { operation: action.operation, context: action.context };
    }
    const algebraFactory = new AlgebraFactory(action.context.getSafe(KeysInitQuery.dataFactory));
    return {
      operation: pullUpExtends(createTransformationContext(algebraFactory), <Algebra.Operation> action.operation),
      context: action.context,
    };
  }
}
