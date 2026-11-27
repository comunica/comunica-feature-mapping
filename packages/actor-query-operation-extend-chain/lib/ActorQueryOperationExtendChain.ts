import type { MediatorExpressionEvaluatorFactory } from '@comunica/bus-expression-evaluator-factory';
import type { MediatorMergeBindingsContext } from '@comunica/bus-merge-bindings-context';
import type { IActorQueryOperationTypedMediatedArgs } from '@comunica/bus-query-operation';
import { ActorQueryOperationTypedMediated } from '@comunica/bus-query-operation';
import { KeysInitQuery } from '@comunica/context-entries';
import type { IActorTest, TestResult } from '@comunica/core';
import { passTestVoid } from '@comunica/core';
import type {
  Bindings,
  BindingsStream,
  ComunicaDataFactory,
  IActionContext,
  IQueryOperationResult,
} from '@comunica/types';
import { Algebra } from '@comunica/utils-algebra';
import { BindingsFactory, bindingsToString } from '@comunica/utils-bindings-factory';
import { isExpressionError } from '@comunica/utils-expression-evaluator';
import { getSafeBindings } from '@comunica/utils-query-operation';
import type * as RDF from '@rdfjs/types';

/**
 * A comunica Extend Chain Query Operation Actor.
 * It evaluates a chain of nested extend operations in a single pass over the bindings of the innermost input,
 * which creates one bindings object per input bindings instead of one per extend operation.
 */
export class ActorQueryOperationExtendChain extends ActorQueryOperationTypedMediated<Algebra.Extend> {
  public readonly mediatorExpressionEvaluatorFactory: MediatorExpressionEvaluatorFactory;
  public readonly mediatorMergeBindingsContext: MediatorMergeBindingsContext;

  public constructor(args: IActorQueryOperationExtendChainArgs) {
    super(args, Algebra.Types.EXTEND);
    this.mediatorExpressionEvaluatorFactory = args.mediatorExpressionEvaluatorFactory;
    this.mediatorMergeBindingsContext = args.mediatorMergeBindingsContext;
  }

  public async testOperation(): Promise<TestResult<IActorTest>> {
    return passTestVoid();
  }

  public async runOperation(operation: Algebra.Extend, context: IActionContext): Promise<IQueryOperationResult> {
    const dataFactory: ComunicaDataFactory = context.getSafe(KeysInitQuery.dataFactory);
    const bindingsFactory = await BindingsFactory.create(this.mediatorMergeBindingsContext, context, dataFactory);

    const { extends: chain, input } = ActorQueryOperationExtendChain.getIndependentExtendChain(operation);
    const output = getSafeBindings(await this.mediatorQueryOperation.mediate({ operation: input, context }));

    // Throw if a variable has already been bound
    const boundVariables = new Set((await output.metadata()).variables.map(({ variable }) => variable.value));
    for (const { variable } of chain) {
      if (boundVariables.has(variable.value)) {
        throw new Error(`Illegal binding to variable '${variable.value}' that has already been bound`);
      }
      boundVariables.add(variable.value);
    }

    const evaluators = await Promise.all(chain.map(async({ variable, expression }) => ({
      variable,
      evaluator: await this.mediatorExpressionEvaluatorFactory.mediate({ algExpr: expression, context }),
    })));

    // Evaluate all expressions on the input bindings, and add their results at once
    const transform = async(bindings: Bindings, next: () => void, push: (pushed: Bindings) => void): Promise<void> => {
      const extensions: [RDF.Variable, RDF.Term][] = [];
      for (const { variable, evaluator } of evaluators) {
        try {
          extensions.push([ variable, await evaluator.evaluate(bindings) ]);
        } catch (error: unknown) {
          if (!isExpressionError(<Error> error)) {
            bindingsStream.emit('error', error);
            return next();
          }
          // An expression error leaves the variable unbound, according to the spec
          this.logWarn(context, `Expression error for extend operation (${(<Error> error).message})` +
            `with bindings '${bindingsToString(bindings)}'`);
        }
      }
      // The variables are not bound yet, so merging can not conflict
      push(extensions.length > 0 ? bindings.merge(bindingsFactory.bindings(extensions))! : bindings);
      next();
    };

    // eslint-disable-next-line ts/no-misused-promises
    const bindingsStream: BindingsStream = output.bindingsStream.transform({ autoStart: false, transform });
    return {
      type: 'bindings',
      bindingsStream,
      async metadata() {
        const outputMetadata = await output.metadata();
        return {
          ...outputMetadata,
          variables: [
            ...outputMetadata.variables,
            ...chain.map(({ variable }) => ({ variable, canBeUndef: false })),
          ],
        };
      },
    };
  }

  /**
   * Collect the nested extend operations of which no expression uses the variable of another one.
   * @param operation The outermost extend operation.
   * @return The collected extend operations from inner to outer, and the input of the innermost one.
   */
  public static getIndependentExtendChain(operation: Algebra.Extend):
  { extends: Algebra.Extend[]; input: Algebra.Operation } {
    const chain = [ operation ];
    let { input } = operation;
    while (input.type === Algebra.Types.EXTEND) {
      const inner = <Algebra.Extend> input;
      if (chain.some(({ expression }) => ActorQueryOperationExtendChain.mayUseVariable(expression, inner.variable))) {
        break;
      }
      chain.unshift(inner);
      input = inner.input;
    }
    return { extends: chain, input };
  }

  /**
   * Check if the value of an expression may depend on a variable.
   * @param expression The expression to inspect.
   * @param variable The variable to look for.
   * @return False if the variable does not occur in the expression, which is only known for terms and function calls.
   */
  public static mayUseVariable(expression: Algebra.Expression, variable: RDF.Variable): boolean {
    switch (expression.subType) {
      case Algebra.ExpressionTypes.TERM:
        return (<Algebra.TermExpression> expression).term.equals(variable);
      case Algebra.ExpressionTypes.OPERATOR:
      case Algebra.ExpressionTypes.NAMED:
        return (<Algebra.OperatorExpression | Algebra.NamedExpression> expression).args
          .some(argument => ActorQueryOperationExtendChain.mayUseVariable(argument, variable));
      default:
        return true;
    }
  }
}

export interface IActorQueryOperationExtendChainArgs extends IActorQueryOperationTypedMediatedArgs {
  /**
   * The mediator to create expression evaluators with.
   */
  mediatorExpressionEvaluatorFactory: MediatorExpressionEvaluatorFactory;
  /**
   * A mediator for creating binding context merge handlers
   */
  mediatorMergeBindingsContext: MediatorMergeBindingsContext;
}
