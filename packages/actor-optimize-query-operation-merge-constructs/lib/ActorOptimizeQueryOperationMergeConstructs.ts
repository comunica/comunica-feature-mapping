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
import { mergeConstructs } from './mergeConstructs';

/**
 * A comunica Merge Constructs Optimize Query Operation Actor.
 * It merges the constructs of a union that read the same records into one construct, which reads them once.
 */
export class ActorOptimizeQueryOperationMergeConstructs extends ActorOptimizeQueryOperation {
  public constructor(args: IActorOptimizeQueryOperationArgs) {
    super(args);
  }

  public async test(_action: IActionOptimizeQueryOperation): Promise<TestResult<IActorTest>> {
    return passTestVoid();
  }

  public async run(action: IActionOptimizeQueryOperation): Promise<IActorOptimizeQueryOperationOutput> {
    if (!algebraUtils.hasOperationType(action.operation, [ Algebra.Types.CONSTRUCT ])) {
      return { operation: action.operation, context: action.context };
    }

    const c = createTransformationContext(new AlgebraFactory(action.context.getSafe(KeysInitQuery.dataFactory)));
    const operation = c.astTransformer.transformNodeSpecific<'unsafe', Algebra.Operation>(
      <Algebra.Operation> action.operation,
      { [Algebra.Types.UNION]: { transform: union => ({ ...union, input: mergeConstructs(c, union.input) }) }},
      {},
    );
    return { operation, context: action.context };
  }
}
