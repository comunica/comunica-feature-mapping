import type { Bindings, Expression, IInternalEvaluator } from '@comunica/types';
import { ExpressionType } from '@comunica/types';
import type { AlgebraFactory } from '@comunica/utils-algebra';
import { Algebra, isKnownSubType } from '@comunica/utils-algebra';
import type { ITermShapeHole, TermShapePart } from './termShapes/TermShape';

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

/**
 * Describe the parts of a mapping function call as the text that {@link concatenateMappingArguments} gives for them:
 * a constant is fixed text, and any other part is a hole that its string value fills.
 * @param parts The arguments of the call that are parts.
 * @param algebraFactory The factory to create the expressions of the holes with.
 * @param describeEncodedVariable Gives the hole of a part that is a variable, if the function encodes referenced
 *   values.
 * @return The parts of the text of the result, in order.
 */
export function describeMappingArguments(
  parts: Algebra.Expression[],
  algebraFactory: AlgebraFactory,
  describeEncodedVariable?: (variable: Algebra.TermExpression) => ITermShapeHole,
): TermShapePart[] {
  return parts.map((part) => {
    if (isKnownSubType(part, Algebra.ExpressionTypes.TERM)) {
      if (part.term.termType === 'Literal' || part.term.termType === 'NamedNode') {
        return part.term.value;
      }
      if (part.term.termType === 'Variable' && describeEncodedVariable) {
        return describeEncodedVariable(part);
      }
    }
    return { text: algebraFactory.createOperatorExpression('str', [ part ]) };
  });
}
