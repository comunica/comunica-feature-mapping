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
import { booleanConstantOf, operationTransformer, solutionModifierChainOf } from '@comunica/utils-mapping';
import { Algebra } from '@traqula/algebra-transformations-1-2';

/**
 * A comunica Prune Empty Operations Optimize Query Operation Actor.
 * It replaces every operation without solutions by the union without operands, bottom-up, so nothing below it is
 * evaluated. A FILTER(FALSE), a JOIN with an empty operand, a VALUES without rows, and an operation over a single empty
 * input are empty. A UNION drops its empty operands, a MINUS or OPTIONAL with an empty operand or a false condition
 * becomes its left operand, and EXISTS of an empty pattern becomes false. A GROUP is kept, as an aggregate
 * over nothing gives one solution, and so are the solution modifiers of the query, whose variables are its answer.
 */
export class ActorOptimizeQueryOperationPruneEmptyOperations extends ActorOptimizeQueryOperation {
  public constructor(args: IActorOptimizeQueryOperationArgs) {
    super(args);
  }

  public async test(_action: IActionOptimizeQueryOperation): Promise<TestResult<IActorTest>> {
    return passTestVoid();
  }

  public async run(action: IActionOptimizeQueryOperation): Promise<IActorOptimizeQueryOperationOutput> {
    const dataFactory = action.context.getSafe(KeysInitQuery.dataFactory);
    const algebraFactory = new AlgebraFactory(dataFactory);
    const operation = <Algebra.Operation> action.operation;
    const sealed = solutionModifierChainOf(operation);
    const empty = (): Algebra.Operation => algebraFactory.createUnion([]);
    const absorbEmptyInput = {
      transform: (single: Algebra.Operation & Algebra.Single, original: Algebra.Operation) =>
        !sealed.has(original) && isEmpty(single.input) ? empty() : single,
    };

    const pruned = operationTransformer.transformNodeSpecific<'unsafe', Algebra.Operation>(operation, {
      [Algebra.Types.JOIN]: { transform: join => join.input.some(isEmpty) ? empty() : join },
      [Algebra.Types.UNION]: { transform: (union) => {
        const branches = union.input.filter(branch => !isEmpty(branch));
        if (branches.length === union.input.length) {
          return union;
        }
        return branches.length === 1 ? branches[0] : { ...union, input: branches };
      } },
      [Algebra.Types.FILTER]: {
        transform: (filter, original) => isEmpty(filter) ? empty() : absorbEmptyInput.transform(filter, original),
      },
      // A SILENT service whose endpoint fails gives one empty solution, whatever its pattern.
      [Algebra.Types.SERVICE]: {
        transform: (service, original) => service.silent ? service : absorbEmptyInput.transform(service, original),
      },
      [Algebra.Types.PROJECT]: absorbEmptyInput,
      [Algebra.Types.EXTEND]: absorbEmptyInput,
      [Algebra.Types.FROM]: absorbEmptyInput,
      [Algebra.Types.DISTINCT]: absorbEmptyInput,
      [Algebra.Types.REDUCED]: absorbEmptyInput,
      [Algebra.Types.SLICE]: absorbEmptyInput,
      [Algebra.Types.GRAPH]: absorbEmptyInput,
      [Algebra.Types.ORDER_BY]: absorbEmptyInput,
      [Algebra.Types.MINUS]: { transform: minus => minus.input.some(isEmpty) ? minus.input[0] : minus },
      [Algebra.Types.LEFT_JOIN]: {
        transform: leftJoin => leftJoin.input.some(isEmpty) ||
          (leftJoin.expression !== undefined && booleanConstantOf(leftJoin.expression) === false) ?
          leftJoin.input[0] :
          leftJoin,
      },
      [Algebra.Types.VALUES]: { transform: values => values.bindings.length === 0 ? empty() : values },
    }, { [Algebra.Types.EXPRESSION]: { [Algebra.ExpressionTypes.EXISTENCE]: {
      transform: existence => isEmpty(existence.input) ?
        algebraFactory.createTermExpression(dataFactory.literal(
          String(existence.not),
          dataFactory.namedNode('http://www.w3.org/2001/XMLSchema#boolean'),
        )) :
        existence,
    }}});
    return { operation: pruned, context: action.context };
  }
}

/**
 * Check if an operation has no solutions by construction: a FILTER(FALSE), or a union without operands.
 * @param operation The operation.
 * @return If it is either.
 */
function isEmpty(operation: Algebra.Operation): boolean {
  return (operation.type === Algebra.Types.FILTER && booleanConstantOf(operation.expression) === false) ||
    (operation.type === Algebra.Types.UNION && operation.input.length === 0);
}
