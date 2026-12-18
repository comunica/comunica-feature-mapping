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
import { pushDownAssertions } from './pushDownAssertions';

/**
 * A comunica Push Down Assertions Optimize Query Operation Actor.
 * It pushes every filter that fixes, equates or confines the term type of variables as deep into the plan as it goes,
 * drops what the operation below it already guarantees, pushes the term a join operand binds a key to into the operands
 * it is joined with, and empties the branches that never join.
 */
export class ActorOptimizeQueryOperationPushDownAssertions extends ActorOptimizeQueryOperation {
  public constructor(args: IActorOptimizeQueryOperationArgs) {
    super(args);
  }

  public async test(_action: IActionOptimizeQueryOperation): Promise<TestResult<IActorTest>> {
    return passTestVoid();
  }

  public async run(action: IActionOptimizeQueryOperation): Promise<IActorOptimizeQueryOperationOutput> {
    if (!algebraUtils.hasOperationType(action.operation, [
      Algebra.Types.FILTER,
      Algebra.Types.JOIN,
      Algebra.Types.LEFT_JOIN,
      Algebra.Types.MINUS,
    ])) {
      return { operation: action.operation, context: action.context };
    }
    const algebraFactory = new AlgebraFactory(action.context.getSafe(KeysInitQuery.dataFactory));
    return {
      operation: pushDownAssertions(createTransformationContext(algebraFactory), <Algebra.Operation> action.operation),
      context: action.context,
    };
  }
}
