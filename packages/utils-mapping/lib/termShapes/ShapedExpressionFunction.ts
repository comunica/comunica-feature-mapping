import type { Algebra, AlgebraFactory } from '@comunica/utils-algebra';
import type { CallShapeDescriber, ITermShape } from './TermShape';

/**
 * An expression function that knows the shape of the terms that calls of itself give.
 * A function declares this next to its implementation, so that whoever compares its results hard-codes nothing about
 * it.
 */
export interface IShapedExpressionFunction {
  /**
   * Give the shape of the term that a call of this function gives, if the function knows one.
   * @param args The arguments of the call.
   * @param algebraFactory The factory to create the expressions of the holes with.
   * @return A shape that every term the call gives has, or undefined if the function knows none for this call.
   */
  describeCallShape: (args: Algebra.Expression[], algebraFactory: AlgebraFactory) => ITermShape | undefined;
}

/**
 * Check if an expression function declares the shape of the terms that its calls give.
 * @param expressionFunction An expression function, as a function factory gives it.
 * @return If it has a describeCallShape method.
 */
export function isShapedExpressionFunction(
  expressionFunction: object,
): expressionFunction is IShapedExpressionFunction {
  return 'describeCallShape' in expressionFunction && typeof expressionFunction.describeCallShape === 'function';
}

/**
 * Create the describer of the shapes that some functions declare for their calls.
 * @param shapedFunctions The functions that declare shapes, by name.
 * @param algebraFactory The factory that the functions create the expressions of holes with.
 * @return Gives the shape of a call, which is none for a function that declares none.
 */
export function createCallShapeDescriber(
  shapedFunctions: ReadonlyMap<string, IShapedExpressionFunction>,
  algebraFactory: AlgebraFactory,
): CallShapeDescriber {
  return (functionName, args) => shapedFunctions.get(functionName)?.describeCallShape(args, algebraFactory);
}
