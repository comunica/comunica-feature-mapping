import type { Algebra, AlgebraFactory } from '@comunica/utils-algebra';

/**
 * An expression function that knows calls of itself that equal a simpler expression.
 * A function declares this next to its implementation, so that whoever rewrites its calls hard-codes nothing about it.
 */
export interface ISimplifiableExpressionFunction {
  /**
   * Give a simpler expression for a call of this function, if the function knows one.
   * @param args The arguments of the call.
   * @param algebraFactory The factory to create the simpler expression with.
   * @return An expression that gives the same term as the call wherever the call gives one, and fails wherever it
   *   fails, or undefined to keep the call.
   */
  simplifyCall: (args: Algebra.Expression[], algebraFactory: AlgebraFactory) => Algebra.Expression | undefined;
}

/**
 * Check if an expression function declares simpler expressions for calls of itself.
 * @param expressionFunction An expression function, as a function factory gives it.
 * @return If it has a simplifyCall method.
 */
export function isSimplifiableExpressionFunction(
  expressionFunction: object,
): expressionFunction is ISimplifiableExpressionFunction {
  return 'simplifyCall' in expressionFunction && typeof expressionFunction.simplifyCall === 'function';
}
