import type { Bindings, Expression, IInternalEvaluator } from '@comunica/types';
import { ExpressionType } from '@comunica/types';

/**
 * Concatenate the string values of the arguments of a mapping function, which are the parts of a template or reference.
 * @param args The arguments of the function call.
 * @param start The index of the first argument that is a part.
 * @param mapping The bindings to evaluate the arguments on.
 * @param exprEval The evaluator of nested expressions.
 * @param encodeReferencedValue Encodes the value of an argument that is a variable, which is a referenced value.
 * @return The concatenated value.
 * @throws ExpressionError if a referenced value is missing.
 */
export async function concatenateMappingArguments(
  args: Expression[],
  start: number,
  mapping: Bindings,
  exprEval: IInternalEvaluator,
  encodeReferencedValue?: (value: string) => string,
): Promise<string> {
  let value = '';
  for (let index = start; index < args.length; index++) {
    const part = args[index];
    // Terms and variables are read without the asynchronous evaluation of nested expressions
    const term = exprEval.evaluateDirectly?.(part, mapping) ??
      await exprEval.evaluatorExpressionEvaluation(part, mapping);
    value += encodeReferencedValue && part.expressionType === ExpressionType.Variable ?
      encodeReferencedValue(term.str()) :
      term.str();
  }
  return value;
}
