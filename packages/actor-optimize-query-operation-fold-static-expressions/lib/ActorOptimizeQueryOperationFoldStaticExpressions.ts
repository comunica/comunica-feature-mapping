import type { MediatorExpressionEvaluatorFactory } from '@comunica/bus-expression-evaluator-factory';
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
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import {
  booleanConstantOf,
  createBooleanExpression,
  foldsToConstantTerm,
  isBooleanValued,
  operationTransformer,
  withoutBooleanCast,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';

/**
 * A comunica Fold Static Expressions Optimize Query Operation Actor.
 * It replaces every expression without variables by its value, and an `&&` or `||` with an absorbing operand by it.
 * It drops a true conjunct or false disjunct beside a boolean or where only its truth value is read, and a FILTER or
 * OPTIONAL condition that is true.
 */
export class ActorOptimizeQueryOperationFoldStaticExpressions extends ActorOptimizeQueryOperation {
  public readonly mediatorExpressionEvaluatorFactory: MediatorExpressionEvaluatorFactory;

  public constructor(args: IActorOptimizeQueryOperationFoldStaticExpressionsArgs) {
    super(args);
    this.mediatorExpressionEvaluatorFactory = args.mediatorExpressionEvaluatorFactory;
  }

  public async test(_action: IActionOptimizeQueryOperation): Promise<TestResult<IActorTest>> {
    return passTestVoid();
  }

  public async run(action: IActionOptimizeQueryOperation): Promise<IActorOptimizeQueryOperationOutput> {
    if (!algebraUtils.hasOperationType(action.operation, [ Algebra.Types.EXPRESSION ])) {
      return { operation: action.operation, context: action.context };
    }

    const dataFactory = action.context.getSafe(KeysInitQuery.dataFactory);
    const algebraFactory = new AlgebraFactory(dataFactory);
    const emptyBindings = new BindingsFactory(dataFactory).bindings();

    const evaluate = async(expression: Algebra.Expression): Promise<RDF.Term> => {
      const expressionEvaluator = await this.mediatorExpressionEvaluatorFactory
        .mediate({ algExpr: expression, context: action.context });
      return expressionEvaluator.evaluate(emptyBindings);
    };

    const foldExpression = (expression: Algebra.Expression): Algebra.Expression | Promise<Algebra.Expression> => {
      if (expression.subType === Algebra.ExpressionTypes.OPERATOR &&
            (expression.operator === '&&' || expression.operator === '||')) {
        // Each operand is read by its effective boolean value, so a cast of it to a boolean is dropped.
        expression.args = expression.args.map(withoutBooleanCast);
        // False and anything is false, and true or anything is true, also where the other operand raises an error.
        const absorbingValue = expression.operator === '||';
        if (expression.args.some(argument => booleanConstantOf(argument) === absorbingValue)) {
          return createBooleanExpression({ AF: algebraFactory }, absorbingValue);
        }
        if (expression.args.every(argument => booleanConstantOf(argument) === !absorbingValue)) {
          return createBooleanExpression({ AF: algebraFactory }, !absorbingValue);
        }
        // `true && b` and `false || b` are `b` where `b` is boolean-valued, and cast `b` to a boolean otherwise.
        const castOperand = withoutBooleanCast(expression);
        if (castOperand !== expression && isBooleanValued(castOperand)) {
          return castOperand;
        }
      }
      // An error is not false in every context, such as COALESCE, so an expression that raises is kept.
      return foldsToConstantTerm(expression) ?
        evaluate(expression).then(term => algebraFactory.createTermExpression(term), () => expression) :
        expression;
    };

    // A condition is read by its effective boolean value, so a cast of it to a boolean is dropped.
    const foldFilter = (filter: Algebra.Filter): Algebra.Operation => booleanConstantOf(filter.expression) === true ?
      filter.input :
        { ...filter, expression: withoutBooleanCast(filter.expression) };
    const foldLeftJoin = ({ expression, ...leftJoin }: Algebra.LeftJoin): Algebra.LeftJoin =>
      expression === undefined || booleanConstantOf(expression) === true ?
        leftJoin :
          { ...leftJoin, expression: withoutBooleanCast(expression) };

    // A post-order traversal folds the arguments of an expression, and the condition of a FILTER or OPTIONAL,
    // before the node itself.
    return {
      context: action.context,
      operation: await operationTransformer.transformNodeAsync<'unsafe', Algebra.Operation>(
        <Algebra.Operation> action.operation,
        {
          [Algebra.Types.EXPRESSION]: { transform: foldExpression },
          [Algebra.Types.FILTER]: { transform: foldFilter },
          [Algebra.Types.LEFT_JOIN]: { transform: foldLeftJoin },
        },
      ),
    };
  }
}

export interface IActorOptimizeQueryOperationFoldStaticExpressionsArgs extends IActorOptimizeQueryOperationArgs {
  /**
   * The mediator to create the evaluators of expressions with.
   */
  mediatorExpressionEvaluatorFactory: MediatorExpressionEvaluatorFactory;
}
