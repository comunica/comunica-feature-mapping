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
 * It evaluates a chain of nested extend operations in a single pass over the bindings of the innermost input.
 * Extend operations that do not depend on each other are added to the bindings at once.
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

    // Collect the nested extend operations, and evaluate the input of the innermost one
    const { layers, input } = ActorQueryOperationExtendChain.getExtendLayers(operation);
    const chain = layers.flat();
    const output = getSafeBindings(await this.mediatorQueryOperation.mediate({ operation: input, context }));

    // Throw if a variable has already been bound
    const boundVariables = new Set((await output.metadata()).variables.map(({ variable }) => variable.value));
    for (const { variable } of chain) {
      if (boundVariables.has(variable.value)) {
        throw new Error(`Illegal binding to variable '${variable.value}' that has already been bound`);
      }
      boundVariables.add(variable.value);
    }

    const evaluatorLayers = await Promise.all(layers.map(layer => Promise.all(layer
      .map(async({ variable, expression }) => ({
        variable,
        evaluator: await this.mediatorExpressionEvaluatorFactory.mediate({ algExpr: expression, context }),
      })))));

    // Evaluate the expressions of each layer on the bindings of the previous one, and add their results at once
    const transform = async(bindings: Bindings, next: () => void, push: (pushed: Bindings) => void): Promise<void> => {
      for (const evaluatorLayer of evaluatorLayers) {
        const extensions: [RDF.Variable, RDF.Term][] = [];
        for (const { variable, evaluator } of evaluatorLayer) {
          try {
            extensions.push([ variable, await evaluator.evaluate(bindings) ]);
          } catch (error: unknown) {
            if (!isExpressionError(<Error> error)) {
              bindingsStream.emit('error', error);
              return next();
            }
            // An expression error leaves the variable unbound, according to the spec
            // The bindings are only serialized if a logger is set, as this happens for every missing value
            const errorBindings = bindings;
            this.logWarn(
              context,
              `Expression error for extend operation (${(<Error> error).message})`,
              () => ({ bindings: bindingsToString(errorBindings) }),
            );
          }
        }
        if (extensions.length === 1) {
          bindings = bindings.set(extensions[0][0], extensions[0][1]);
        } else if (extensions.length > 1) {
          // The variables are not bound yet, so merging can not conflict
          bindings = bindings.merge(bindingsFactory.bindings(extensions))!;
        }
      }
      push(bindings);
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
   * Group nested extend operations into layers, such that an expression only uses variables of earlier layers.
   * The number of layers is the length of the longest chain of extend operations that depend on each other.
   * @param operation The outermost extend operation.
   * @return The layers in evaluation order, and the input of the innermost extend operation.
   */
  public static getExtendLayers(operation: Algebra.Extend): { layers: Algebra.Extend[][]; input: Algebra.Operation } {
    const chain = [ operation ];
    let { input } = operation;
    while (input.type === Algebra.Types.EXTEND) {
      chain.unshift(<Algebra.Extend> input);
      input = (<Algebra.Extend> input).input;
    }

    const layers: Algebra.Extend[][] = [];
    const layerIndexes: number[] = [];
    for (const [ index, { variable, expression }] of chain.entries()) {
      let layerIndex = 0;
      for (const [ innerIndex, inner ] of chain.slice(0, index).entries()) {
        if (ActorQueryOperationExtendChain.mayUseVariable(expression, inner.variable)) {
          // The expression needs the variable of the inner operation to be bound
          layerIndex = Math.max(layerIndex, layerIndexes[innerIndex] + 1);
        } else if (ActorQueryOperationExtendChain.mayUseVariable(inner.expression, variable)) {
          // The expression of the inner operation must not see this variable, which is bound after it
          layerIndex = Math.max(layerIndex, layerIndexes[innerIndex]);
        }
      }
      layerIndexes.push(layerIndex);
      (layers[layerIndex] ??= []).push(chain[index]);
    }
    return { layers, input };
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
