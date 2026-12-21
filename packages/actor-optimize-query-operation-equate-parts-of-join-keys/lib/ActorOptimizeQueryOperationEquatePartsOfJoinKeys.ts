import type {
  IActionOptimizeQueryOperation,
  IActorOptimizeQueryOperationArgs,
  IActorOptimizeQueryOperationOutput,
} from '@comunica/bus-optimize-query-operation';
import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import { KeysInitQuery } from '@comunica/context-entries';
import type { IActorTest, TestResult } from '@comunica/core';
import { passTestVoid } from '@comunica/core';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { equatePartsOfJoinKeys } from './equatePartsOfJoinKeys';

/**
 * A comunica Equate Parts Of Join Keys Optimize Query Operation Actor.
 * Where the operands of a join generate a join key with term generators that give the same term only for the same
 * texts of their parts, it lets them bind those texts too, so that they also join on them.
 */
export class ActorOptimizeQueryOperationEquatePartsOfJoinKeys extends ActorOptimizeQueryOperation {
  public constructor(args: IActorOptimizeQueryOperationArgs) {
    super(args);
  }

  public async test(_action: IActionOptimizeQueryOperation): Promise<TestResult<IActorTest>> {
    return passTestVoid();
  }

  public async run(action: IActionOptimizeQueryOperation): Promise<IActorOptimizeQueryOperationOutput> {
    const algebraFactory = new AlgebraFactory(action.context.getSafe(KeysInitQuery.dataFactory));
    return { operation: equatePartsOfJoinKeys(action.operation, algebraFactory), context: action.context };
  }
}
