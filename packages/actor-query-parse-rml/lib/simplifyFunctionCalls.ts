import type { Algebra } from '@comunica/utils-algebra';
import { Algebra as AlgebraTypes, algebraUtils } from '@comunica/utils-algebra';

/**
 * Gives the simpler expression that a function declares for a call of itself, if any.
 * The function owns this fact, so no rewrite names a function.
 */
export type FunctionCallSimplifier = (functionName: string, args: Algebra.Expression[]) =>
Algebra.Expression | undefined;

/**
 * Replace each call of a function by the simpler expression that the function declares for it.
 *
 * The to-literal function declares `to-literal(xsd:string, ?x)` to be `STR(?x)`, which says in SPARQL what a join key
 * of a mapping compares: the string value of a reference.
 *
 * @param operation An operation.
 * @param simplifyFunctionCall Gives the simpler expression that a function declares for a call of itself.
 * @return The operation with the simplified calls, innermost first.
 */
export function simplifyFunctionCalls<T extends Algebra.Operation>(
  operation: T,
  simplifyFunctionCall: FunctionCallSimplifier,
): T {
  return <T> algebraUtils.mapOperationSub(operation, {}, {
    [AlgebraTypes.Types.EXPRESSION]: {
      [AlgebraTypes.ExpressionTypes.NAMED]: {
        transform: call => simplifyFunctionCall(call.name.value, call.args) ?? call,
      },
    },
  });
}
