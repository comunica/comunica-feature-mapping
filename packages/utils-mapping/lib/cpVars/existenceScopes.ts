import type { Algebra as A, Algebra } from '@traqula/algebra-transformations-1-2';
import { ExpressionTypes, Types } from '@traqula/algebra-transformations-1-2';
import type { PreOrderMappingReturn } from '@traqula/core-ast';
import { forEveryNodeType } from '@traqula/core-ast';
import type { CPMeta, RangeContext } from './certainlyBoundVars';
import { cpMetaOf, joinedMeta } from './certainlyBoundVars';
import { containsExistenceExpression, holdsExpression } from './expressionHelpers';
import { getInputs } from './operationhelpers';
import { operationTransformer } from './utils';

/**
 * @fileoverview Rewriting EXISTS patterns in the scope of the solution they are evaluated for.
 *
 * SPARQL 1.2 joins that solution into every group of the pattern. A pass therefore first rewrites the plan around
 * the EXISTS patterns, and then each pattern with that solution as `existenceScope`: the scope is only known once the
 * pass has placed the EXISTS. A pass that places no EXISTS, such as the unfolding, can rewrite the patterns first.
 */

/** A pass that leaves EXISTS patterns alone, rewriting an operation in a context. */
export type ExistenceScopedPass<C> = (context: C, op: Algebra.Operation) => Algebra.Operation;

/**
 * The traversal callback with which a pass leaves EXISTS patterns alone. Used for every expression, it skips them too,
 * which is harmless as only an EXISTS holds operations.
 */
export const leaveExistencePatterns = { preVisitor: () => ({ continue: false }) };

/**
 * The `algebraUtils.mapOperationPreOrder` callback with which a pass leaves EXISTS patterns alone.
 * @param expression - The expression to leave as it is
 * @returns the instruction not to descend into it
 */
export function leaveExistencePatternsPreOrder(expression: Algebra.Expression): PreOrderMappingReturn {
  return { newValue: expression, continue: false };
}

/**
 * Rewrites an operation with a pass, then the pattern of each EXISTS in it with the solution it is evaluated for as
 * `existenceScope`. A `SERVICE` is left as it stands, as its endpoint evaluates its pattern.
 * @param c - The context to rewrite in
 * @param op - The operation to rewrite, which is left untouched
 * @param pass - The pass, which leaves EXISTS patterns alone
 * @returns the rewritten operation
 */
export function rewriteInExistenceScopes<C extends RangeContext, T extends Algebra.Operation>(
  c: C,
  op: T,
  pass: ExistenceScopedPass<C>,
): T {
  const rewriteTree: ExistenceScopedPass<C> = (context, tree) =>
    rewriteExistencePatternsOf(context, pass(context, tree), rewriteTree);
  // A plan without EXISTS, the common case, skips the walk over the plan.
  return <T> (holdsExistence(op) ? rewriteTree(c, op) : pass(c, op));
}

/**
 * Rewrites the pattern of each EXISTS in an operation where it sits, with the solution it is evaluated for as
 * `existenceScope`, then the operation with a pass. For a pass that moves no EXISTS and adds operations not to rewrite,
 * such as mapping bodies. A `SERVICE` is left as it stands.
 * @param c - The context to rewrite in
 * @param op - The operation to rewrite, which is left untouched
 * @param pass - The pass, which leaves EXISTS patterns alone
 * @returns the rewritten operation
 */
export function rewriteInExistenceScopesBeforePass<C extends RangeContext, T extends Algebra.Operation>(
  c: C,
  op: T,
  pass: ExistenceScopedPass<C>,
): T {
  if (!holdsExistence(op)) {
    return <T> pass(c, op);
  }
  const rewriteTree: ExistenceScopedPass<C> = (context, tree) =>
    pass(context, rewriteExistencePatternsOf(context, tree, rewriteTree));
  return <T> rewriteTree(c, op);
}

/**
 * Whether the solution an EXISTS is evaluated for may bind a variable, which then keeps its value whatever the pattern
 * of the EXISTS binds it to. A variable that every solution binds, but to no term type, is one too: there is no such
 * solution, but the pattern has the variable in scope.
 * @param scope - The `existenceScope`, undefined outside an EXISTS
 * @param name - The name of the variable
 * @returns whether it may bind it
 */
export function isOuterVariable(scope: CPMeta | undefined, name: string): boolean {
  return scope !== undefined && (scope.cVars.has(name) || scope.vRanges.canBind(name));
}

/**
 * Whether an operation holds an EXISTS.
 * @param op - The operation to read
 * @returns whether it does
 */
export function holdsExistence(op: Algebra.Operation): boolean {
  return holdsExpression(op, expression => expression.subType === ExpressionTypes.EXISTENCE);
}

/**
 * Rewrites the pattern of each EXISTS in an operation outside a `SERVICE`, with the solution it is evaluated for as
 * `existenceScope`.
 * @param c - The context the operation is in
 * @param op - The operation
 * @param rewritePattern - The rewrite of one pattern, in its scope
 * @returns the rewritten operation, a new tree
 */
function rewriteExistencePatternsOf<C extends RangeContext>(
  c: C,
  op: Algebra.Operation,
  rewritePattern: ExistenceScopedPass<C>,
): Algebra.Operation {
  return operationTransformer.transformNode<'unsafe', Algebra.Operation>(
    op,
    forEveryNodeType(
      // The copy is new, so it is changed in place; each EXISTS gets a pattern of its own.
      { transform: (copy: Algebra.Operation) => rewriteExistenceExpressionsOf(c, copy, (context, existence) =>
        ({ ...existence, input: rewritePattern(context, existence.input) })) },
      { [Types.EXPRESSION]: leaveExistencePatterns, [Types.SERVICE]: { preVisitor: () => ({ continue: false }) }},
    ),
  );
}

/**
 * Replaces every EXISTS an operation evaluates, with the solution it is evaluated for as `existenceScope`.
 * @param c - The context the operation is in
 * @param op - The operation, changed in place, whose operands give that solution
 * @param rewriteExistence - The replacement of one EXISTS, in its scope
 * @returns the operation
 */
export function rewriteExistenceExpressionsOf<C extends RangeContext, T extends Algebra.Operation>(
  c: C,
  op: T,
  rewriteExistence: (context: C, existence: Algebra.ExistenceExpression) => Algebra.Expression,
): T {
  if (!expressionsEvaluatedBy(op).some(containsExistenceExpression)) {
    return op;
  }
  const inputs = getInputs(<A.Single | A.Multi> op);
  const patternContext = { ...c, existenceScope: joinedMeta(inputs.map(input => cpMetaOf(c, input))) };
  replaceExpressionsEvaluatedBy(op, expression =>
    operationTransformer.transformNodeSpecific<'unsafe', Algebra.Expression>(expression, {}, { expression: {
      existence: {
        // A nested EXISTS is rewritten with the pattern holding it.
        ...leaveExistencePatterns,
        transform: existence => rewriteExistence(patternContext, existence),
      },
    }}));
  return op;
}

/** An operation, indexed by the keys that may hold the expressions it evaluates. */
type ExpressionFields = Record<string, Algebra.Expression | Algebra.Expression[] | undefined>;

/**
 * Per type of operation that evaluates expressions per solution of its input, the key that holds them.
 */
const evaluatedExpressionsKeys: Partial<Record<string, 'expression' | 'expressions' | 'aggregates'>> = {
  [Types.FILTER]: 'expression',
  [Types.EXTEND]: 'expression',
  [Types.LEFT_JOIN]: 'expression',
  [Types.ORDER_BY]: 'expressions',
  [Types.GROUP]: 'aggregates',
};

/**
 * The expressions an operation evaluates per solution of its input, or of its joined inputs for an OPTIONAL.
 * @param op - The operation to read
 * @returns its expressions
 */
export function expressionsEvaluatedBy(op: Algebra.Operation): Algebra.Expression[] {
  const key = evaluatedExpressionsKeys[op.type];
  const held = key === undefined ? undefined : (<ExpressionFields> <unknown> op)[key];
  return held === undefined ? [] : [ held ].flat();
}

/**
 * Replaces each expression an operation evaluates per solution of its input.
 * @param op - The operation, changed in place, which evaluates an expression
 * @param replace - Gives the replacement of one expression
 */
function replaceExpressionsEvaluatedBy(
  op: Algebra.Operation,
  replace: (expression: Algebra.Expression) => Algebra.Expression,
): void {
  const fields = <ExpressionFields> <unknown> op;
  const key = <string> evaluatedExpressionsKeys[op.type];
  const held = <Algebra.Expression | Algebra.Expression[]> fields[key];
  fields[key] = Array.isArray(held) ? held.map(replace) : replace(held);
}
