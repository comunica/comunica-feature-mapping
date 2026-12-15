import { Algebra, algebraUtils } from '@comunica/utils-algebra';

/**
 * Get the functions that some operations call by name, of those that declare a fact about themselves.
 * Whoever reads such a fact asks the function for it, so that it names no function.
 * @param operations The operations.
 * @param resolveFunction Gives the function of a name, as a function factory creates it, if there is one.
 * @param declaresFact Checks if a function declares the fact.
 * @return The functions that declare the fact, by name.
 */
export async function resolveCalledFunctions<DeclaringFunction extends object>(
  operations: Algebra.Operation[],
  resolveFunction: (functionName: string) => Promise<object | undefined>,
  declaresFact: (expressionFunction: object) => expressionFunction is DeclaringFunction,
): Promise<Map<string, DeclaringFunction>> {
  const functionNames = new Set<string>();
  for (const operation of operations) {
    algebraUtils.visitOperation(operation, {
      [Algebra.Types.EXPRESSION]: { visitor: (expression) => {
        if (expression.subType === Algebra.ExpressionTypes.NAMED) {
          functionNames.add(expression.name.value);
        }
      } },
    });
  }
  const declaringFunctions = new Map<string, DeclaringFunction>();
  for (const functionName of functionNames) {
    const expressionFunction = await resolveFunction(functionName);
    if (expressionFunction && declaresFact(expressionFunction)) {
      declaringFunctions.set(functionName, expressionFunction);
    }
  }
  return declaringFunctions;
}
