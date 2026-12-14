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
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';

/**
 * A comunica Fold Static Expressions Optimize Query Operation Actor.
 * It replaces every expression without variables by the term it evaluates to, a conjunction with a false operand,
 * or a disjunction with a true one, by that operand, and drops a true conjunct or false disjunct beside a boolean.
 * A FILTER or OPTIONAL whose condition folds to true loses that condition.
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

    const foldExpression = async(expression: Algebra.Expression): Promise<Algebra.Expression> => {
      if (foldsToConstantTerm(expression)) {
        try {
          return algebraFactory.createTermExpression(await evaluate(expression));
        } catch {
          // An error is not false in every context, such as COALESCE, so an expression that raises is kept.
        }
      }

      // False and anything is false, and true or anything is true, also where the other operand raises an error.
      // True and a boolean is that boolean, and so is false or one; for any other operand, it is its truth value.
      if (expression.subType === Algebra.ExpressionTypes.OPERATOR &&
            (expression.operator === '&&' || expression.operator === '||')) {
        const absorbing = expression.operator === '||';
        if (expression.args.some(argument => booleanConstantOf(argument) === absorbing)) {
          return createBooleanExpression({ AF: algebraFactory }, absorbing);
        }
        const operands = expression.args.filter(argument => booleanConstantOf(argument) !== !absorbing);
        if (operands.length === 1 && isBooleanValued(operands[0])) {
          return operands[0];
        }
      }
      return expression;
    };

    // A post-order traversal folds the arguments of an expression before the expression itself,
    // and the condition of a FILTER or OPTIONAL before the operation; a condition that folds to true is dropped.
    return {
      context: action.context,
      operation: await operationTransformer.transformNodeAsync<'unsafe', Algebra.Operation>(
        <Algebra.Operation> action.operation,
        {
          [Algebra.Types.EXPRESSION]: { transform: foldExpression },
          [Algebra.Types.FILTER]: { transform: filter =>
            booleanConstantOf(filter.expression) === true ? filter.input : filter },
          [Algebra.Types.LEFT_JOIN]: { transform: leftJoin =>
            leftJoin.expression !== undefined && booleanConstantOf(leftJoin.expression) === true ?
              algebraFactory.createLeftJoin(leftJoin.input[0], leftJoin.input[1]) :
              leftJoin },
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
