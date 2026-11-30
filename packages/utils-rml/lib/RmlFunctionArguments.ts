import type { Bindings, Expression, IInternalEvaluator, TermExpression } from '@comunica/types';
import { ExpressionType } from '@comunica/types';

/**
 * A well-formed language tag, as RML accepts it for a language map.
 */
export const RML_LANGUAGE_TAG = /^(?:[a-z]{2,8}|[ix])(?:-[a-z\d]{1,8})*$/iu;

/**
 * Evaluate an argument of an RML function.
 * @param argument The argument.
 * @param mapping The bindings to evaluate the argument on.
 * @param exprEval The evaluator of nested expressions.
 * @return The term the argument evaluates to.
 * @throws ExpressionError if the argument is a variable without value.
 */
export async function evaluateRmlArgument(
  argument: Expression,
  mapping: Bindings,
  exprEval: IInternalEvaluator,
): Promise<TermExpression> {
  // Terms and variables are read without the asynchronous evaluation of nested expressions
  return exprEval.evaluateDirectly?.(argument, mapping) ?? exprEval.evaluatorExpressionEvaluation(argument, mapping);
}

/**
 * Concatenate the string values of the arguments of an RML function, which are the parts of a template or reference.
 * @param args The arguments of the function call.
 * @param start The index of the first argument that is a part.
 * @param mapping The bindings to evaluate the arguments on.
 * @param exprEval The evaluator of nested expressions.
 * @param encodeReferencedValue Encodes the value of an argument that is a variable, which is a referenced value.
 * @return The concatenated value.
 * @throws ExpressionError if a referenced value is missing.
 */
export async function concatenateRmlArguments(
  args: Expression[],
  start: number,
  mapping: Bindings,
  exprEval: IInternalEvaluator,
  encodeReferencedValue?: (value: string) => string,
): Promise<string> {
  let value = '';
  for (let index = start; index < args.length; index++) {
    const part = args[index];
    const term = await evaluateRmlArgument(part, mapping, exprEval);
    value += encodeReferencedValue && part.expressionType === ExpressionType.Variable ?
      encodeReferencedValue(term.str()) :
      term.str();
  }
  return value;
}
