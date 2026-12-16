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
import { pruneUnjoinableBranches } from './pruneUnjoinableBranches';

/**
 * A comunica Prune Unjoinable Branches Optimize Query Operation Actor.
 * It replaces each union branch and join operand that never joins with the operations it is joined with by
 * FILTER(false), as it binds a shared variable to other terms than they do.
 */
export class ActorOptimizeQueryOperationPruneUnjoinableBranches extends ActorOptimizeQueryOperation {
  public constructor(args: IActorOptimizeQueryOperationArgs) {
    super(args);
  }

  public async test(_action: IActionOptimizeQueryOperation): Promise<TestResult<IActorTest>> {
    return passTestVoid();
  }

  public async run(action: IActionOptimizeQueryOperation): Promise<IActorOptimizeQueryOperationOutput> {
    const joinTypes = [ Algebra.Types.JOIN, Algebra.Types.LEFT_JOIN, Algebra.Types.MINUS ];
    if (!algebraUtils.hasOperationType(action.operation, joinTypes)) {
      return { operation: action.operation, context: action.context };
    }
    const algebraFactory = new AlgebraFactory(action.context.getSafe(KeysInitQuery.dataFactory));
    return {
      operation: pruneUnjoinableBranches(
        createTransformationContext(algebraFactory),
        <Algebra.Operation> action.operation,
      ),
      context: action.context,
    };
  }
}
