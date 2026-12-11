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
import { createTransformationContext } from '@comunica/utils-mapping';
import type { Algebra } from '@traqula/algebra-transformations-1-2';
import { pruneEmptyOperations } from './pruneEmptyOperations';

/**
 * A comunica Prune Empty Operations Optimize Query Operation Actor.
 * It replaces every operation that has no solutions by the union without operands, so nothing below it is evaluated.
 */
export class ActorOptimizeQueryOperationPruneEmptyOperations extends ActorOptimizeQueryOperation {
  public constructor(args: IActorOptimizeQueryOperationArgs) {
    super(args);
  }

  public async test(_action: IActionOptimizeQueryOperation): Promise<TestResult<IActorTest>> {
    return passTestVoid();
  }

  public async run(action: IActionOptimizeQueryOperation): Promise<IActorOptimizeQueryOperationOutput> {
    const context = createTransformationContext(new AlgebraFactory(action.context.getSafe(KeysInitQuery.dataFactory)));
    return {
      operation: pruneEmptyOperations(context, <Algebra.Operation> action.operation),
      context: action.context,
    };
  }
}
