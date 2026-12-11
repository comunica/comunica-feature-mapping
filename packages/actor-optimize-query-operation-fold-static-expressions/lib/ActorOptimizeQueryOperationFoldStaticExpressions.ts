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
  operationTransformer,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';
import { termToString } from 'rdf-string';

/**
 * A comunica Fold Static Expressions Optimize Query Operation Actor.
 * It replaces every expression without variables by the term it evaluates to, and a conjunction with a false operand,
 * or a disjunction with a true one, by that operand.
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

    // A plan repeats few static expressions many times, like the comparison of a constant graph in every construct.
    const foldedTerms = new Map<string, Promise<RDF.Term>>();
    const evaluate = (expression: Algebra.OperatorExpression | Algebra.NamedExpression): Promise<RDF.Term> => {
      const key = JSON.stringify([
        expression.subType === Algebra.ExpressionTypes.OPERATOR ? expression.operator : expression.name.value,
        ...expression.args.map(argument => termToString((<Algebra.TermExpression> argument).term)),
      ]);
      let folded = foldedTerms.get(key);
      if (folded === undefined) {
        folded = (async() => {
          const expressionEvaluator = await this.mediatorExpressionEvaluatorFactory
            .mediate({ algExpr: expression, context: action.context });
          return expressionEvaluator.evaluate(emptyBindings);
        })();
        foldedTerms.set(key, folded);
      }
      return folded;
    };

    // A post-order traversal folds the arguments of an expression before the expression itself.
    return {
      context: action.context,
      operation: await operationTransformer.transformNodeAsync<'unsafe', Algebra.Operation>(
        <Algebra.Operation> action.operation,
        { [Algebra.Types.EXPRESSION]: { transform: async(expression) => {
          if (foldsToConstantTerm(expression)) {
            try {
              return algebraFactory.createTermExpression(await evaluate(
                <Algebra.OperatorExpression | Algebra.NamedExpression> expression,
              ));
            } catch {
              // An error is not false in every context, such as COALESCE, so an expression that raises is kept.
            }
          }

          // False and anything is false, and true or anything is true, also where the other operand raises an error.
          if (expression.subType === Algebra.ExpressionTypes.OPERATOR &&
                (expression.operator === '&&' || expression.operator === '||')) {
            const absorbing = expression.operator === '||';
            if (expression.args.some(argument => booleanConstantOf(argument) === absorbing)) {
              return createBooleanExpression({ AF: algebraFactory }, absorbing);
            }
          }
          return expression;
        } }},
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
