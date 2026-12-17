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
import { pushDownProjections } from './pushDownProjections';

/**
 * A comunica Push Down Projections Optimize Query Operation Actor.
 * It drops every BIND whose variable nothing above reads, narrows every projection to the variables read above it,
 * and drops a projection that another projection, CONSTRUCT, ASK or GROUP above it makes redundant.
 */
export class ActorOptimizeQueryOperationPushDownProjections extends ActorOptimizeQueryOperation {
  public constructor(args: IActorOptimizeQueryOperationArgs) {
    super(args);
  }

  public async test(_action: IActionOptimizeQueryOperation): Promise<TestResult<IActorTest>> {
    return passTestVoid();
  }

  public async run(action: IActionOptimizeQueryOperation): Promise<IActorOptimizeQueryOperationOutput> {
    if (!algebraUtils.hasOperationType(action.operation, [ Algebra.Types.EXTEND, Algebra.Types.PROJECT ])) {
      return { operation: action.operation, context: action.context };
    }
    const algebraFactory = new AlgebraFactory(action.context.getSafe(KeysInitQuery.dataFactory));
    return {
      operation: pushDownProjections(createTransformationContext(algebraFactory), <Algebra.Operation> action.operation),
      context: action.context,
    };
  }
}
