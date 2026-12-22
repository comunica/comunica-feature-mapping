import type { MediatorExpressionEvaluatorFactory } from '@comunica/bus-expression-evaluator-factory';
import type { MediatorMergeBindingsContext } from '@comunica/bus-merge-bindings-context';
import type { IActorQueryOperationTypedMediatedArgs } from '@comunica/bus-query-operation';
import { ActorQueryOperationTypedMediated } from '@comunica/bus-query-operation';
import { KeysInitQuery } from '@comunica/context-entries';
import type { IActorTest, TestResult } from '@comunica/core';
import { failTest, passTestVoid } from '@comunica/core';
import type {
  Bindings,
  BindingsStream,
  IActionContext,
  IExpressionEvaluator,
  IQueryOperationResult,
  MetadataVariable,
} from '@comunica/types';
import { Algebra } from '@comunica/utils-algebra';
import { BindingsFactory, bindingsToString } from '@comunica/utils-bindings-factory';
import { isExpressionError } from '@comunica/utils-expression-evaluator';
import type { ChainBind } from '@comunica/utils-mapping';
import { getMappingFunctionVariableNames, operationTransformer, peelExtends } from '@comunica/utils-mapping';
import { canExpressionBeUndef, getOperationSource, getSafeBindings } from '@comunica/utils-query-operation';
import type * as RDF from '@rdfjs/types';
import { groupIndependentBinds } from './groupIndependentBinds';

/**
 * A comunica Extend Chain Query Operation Actor.
 * It evaluates the whole EXTEND chain on top of an operation, extending the solutions with independent binds at once.
 */
export class ActorQueryOperationExtendChain extends ActorQueryOperationTypedMediated<Algebra.Extend> {
  public readonly mediatorExpressionEvaluatorFactory: MediatorExpressionEvaluatorFactory;
  public readonly mediatorMergeBindingsContext: MediatorMergeBindingsContext;

  public constructor(args: IActorQueryOperationExtendChainArgs) {
    super(args, Algebra.Types.EXTEND);
    this.mediatorExpressionEvaluatorFactory = args.mediatorExpressionEvaluatorFactory;
    this.mediatorMergeBindingsContext = args.mediatorMergeBindingsContext;
  }

  public async testOperation(operation: Algebra.Extend): Promise<TestResult<IActorTest>> {
    // An operation with a query source is evaluated on that source
    if (getOperationSource(operation)) {
      return failTest(`${this.name} requires an EXTEND operation without query source.`);
    }
    return passTestVoid();
  }

  public async runOperation(operation: Algebra.Extend, context: IActionContext): Promise<IQueryOperationResult> {
    const { core, binds } = peelExtends(
      { astTransformer: operationTransformer },
      <Algebra.Closed<Algebra.Extend>> operation,
      extend => !getOperationSource(extend),
    );
    const output = getSafeBindings(await this.mediatorQueryOperation.mediate({ operation: core, context }));
    const variables = extendVariables((await output.metadata()).variables, binds);

    let bindingsStream = output.bindingsStream;
    for (const group of groupIndependentBinds(binds)) {
      bindingsStream = await this.extendBindingsStream(bindingsStream, group, context);
    }
    return {
      type: 'bindings',
      bindingsStream,
      metadata: async() => ({ ...await output.metadata(), variables }),
    };
  }

  /**
   * Extend every solution of a stream with the binds of a group, which do not read each other's variables.
   * @param bindingsStream The solutions to extend.
   * @param group The binds to extend them with.
   * @param context The action context.
   * @return A new stream of the extended solutions.
   */
  protected async extendBindingsStream(
    bindingsStream: BindingsStream,
    group: ChainBind[],
    context: IActionContext,
  ): Promise<BindingsStream> {
    const bindingsFactory = await BindingsFactory
      .create(this.mediatorMergeBindingsContext, context, context.getSafe(KeysInitQuery.dataFactory));
    const evaluators = await Promise.all(group.map(async({ expression }) => ({
      evaluator: await this.mediatorExpressionEvaluatorFactory.mediate({ algExpr: expression, context }),
      requiredNames: getMappingFunctionVariableNames(expression),
    })));
    const transform = async(bindings: Bindings, done: () => void, push: (extended: Bindings) => void):
    Promise<void> => {
      try {
        // A record without a value gives no term, which is nothing to warn about, and raising an error for it is slow
        const terms = await Promise.all(evaluators.map(({ evaluator, requiredNames }) =>
          requiredNames.every(name => bindings.has(name)) ? this.evaluate(evaluator, bindings, context) : undefined));
        const entries: [RDF.Variable, RDF.Term][] = [];
        for (const [ index, { variable }] of group.entries()) {
          if (terms[index]) {
            entries.push([ variable, terms[index] ]);
          }
        }
        // Merging copies the solution once, and never conflicts, as a bind only binds a variable that is not bound yet
        push(bindings.merge(bindingsFactory.bindings(entries))!);
      } catch (error: unknown) {
        extendedStream.emit('error', error);
      }
      done();
    };
    // eslint-disable-next-line ts/no-misused-promises
    const extendedStream = bindingsStream.transform<Bindings>({ autoStart: false, transform });
    return extendedStream;
  }

  /**
   * Evaluate the expression of a bind on a solution, where an expression error leaves the variable unbound.
   * @param evaluator The evaluator of the expression.
   * @param bindings The solution.
   * @param context The action context, to warn about expression errors in.
   * @return The term to bind, or undefined after an expression error.
   */
  protected async evaluate(
    evaluator: IExpressionEvaluator,
    bindings: Bindings,
    context: IActionContext,
  ): Promise<RDF.Term | undefined> {
    try {
      return await evaluator.evaluate(bindings);
    } catch (error: unknown) {
      if (!isExpressionError(<Error> error)) {
        throw error;
      }
      this.logWarn(
        context,
        `Expression error for extend operation (${(<Error> error).message})`,
        () => ({ bindings: bindingsToString(bindings) }),
      );
      return undefined;
    }
  }
}

/**
 * The variables of the solutions of an EXTEND chain.
 * @param inputVariables The variables of the solutions it extends.
 * @param binds The binds of the chain, in evaluation order.
 * @return The input variables, followed by the variables of the binds.
 */
function extendVariables(inputVariables: MetadataVariable[], binds: ChainBind[]): MetadataVariable[] {
  const variables = [ ...inputVariables ];
  for (const { variable, expression } of binds) {
    if (variables.some(bound => bound.variable.equals(variable))) {
      throw new Error(`Illegal binding to variable '${variable.value}' that has already been bound`);
    }
    // A bind reads what is bound below it in the chain
    variables.push({ variable, canBeUndef: canExpressionBeUndef(expression, () => variables) });
  }
  return variables;
}

export interface IActorQueryOperationExtendChainArgs extends IActorQueryOperationTypedMediatedArgs {
  /**
   * The mediator to create the evaluators of the expressions of the binds with.
   */
  mediatorExpressionEvaluatorFactory: MediatorExpressionEvaluatorFactory;
  /**
   * A mediator for creating binding context merge handlers
   */
  mediatorMergeBindingsContext: MediatorMergeBindingsContext;
}
