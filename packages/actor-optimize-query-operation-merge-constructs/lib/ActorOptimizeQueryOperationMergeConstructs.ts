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
import { Algebra } from '@traqula/algebra-transformations-1-2';
import { mergeConstructs } from './mergeConstructs';

/**
 * A comunica Merge Constructs Optimize Query Operation Actor.
 * It merges the constructs of a union that read the same records, so that each record gives one solution.
 */
export class ActorOptimizeQueryOperationMergeConstructs extends ActorOptimizeQueryOperation {
  public constructor(args: IActorOptimizeQueryOperationArgs) {
    super(args);
  }

  public async test(_action: IActionOptimizeQueryOperation): Promise<TestResult<IActorTest>> {
    return passTestVoid();
  }

  public async run(action: IActionOptimizeQueryOperation): Promise<IActorOptimizeQueryOperationOutput> {
    const c = createTransformationContext(new AlgebraFactory(action.context.getSafe(KeysInitQuery.dataFactory)));
    const operation = c.astTransformer.transformNodeSpecific<'unsafe', Algebra.Operation>(
      <Algebra.Operation> action.operation,
      { [Algebra.Types.UNION]: { transform: (union) => {
        const input = mergeConstructs(c, union.input);
        return input.length === 1 ? input[0] : { ...union, input };
      } }},
      {},
    );
    return { operation, context: action.context };
  }
}
