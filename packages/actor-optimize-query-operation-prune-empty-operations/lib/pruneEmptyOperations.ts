import type { TransformationContext } from '@comunica/utils-mapping';
import {
  cpMetaOf,
  createEmptyOperation,
  isEmptyOperation,
  isExpressionFalse,
  leaveExistencePatterns,
  operationTransformer,
  querySolutionModifiersOf,
  rewriteExistenceExpressionsOf,
  termFalse,
  termTrue,
} from '@comunica/utils-mapping';
import { Algebra } from '@traqula/algebra-transformations-1-2';

/**
 * @fileoverview Replaces every operation without solutions by the union without operands, bottom-up, so nothing
 * evaluates it.
 *
 * An operation is checked once its operands, and the EXISTS patterns it evaluates, are pruned. It has no solutions when
 * it certainly binds a variable whose range is empty, such as a join over incompatible term types, or by these rules:
 * - a JOIN with an empty operand, and FILTER(FALSE) over anything;
 * - a PROJECT, EXTEND, DISTINCT, SERVICE that is not SILENT, or other operation over a single empty input;
 * - `VALUES () {}`.
 * A UNION drops its empty operands, a MINUS or LEFT JOIN with an empty right operand or a false condition becomes its
 * left operand, and `EXISTS { FILTER(FALSE) }` becomes false. A GROUP stays, as an aggregate over nothing gives one
 * solution, and so do the solution modifiers of the query, whose variables are its answer.
 * Dropping an empty operation drops its scope too, which no other operation can observe.
 */

/**
 * Replace every operation of an operation that has no solutions by the union without operands.
 * @param c The context to transform in.
 * @param operation The operation.
 * @return The pruned operation.
 */
export function pruneEmptyOperations(c: TransformationContext, operation: Algebra.Operation): Algebra.Operation {
  const sealed = querySolutionModifiersOf(c, operation);

  /**
   * Create the callback that prunes an operation of a type, once its operands and EXISTS patterns are pruned.
   * @param rule Prunes the operation if its ranges do not.
   * @return The callback.
   */
  function pruneBy<T extends Algebra.Operation>(
    rule: (operation: T, original: Algebra.Operation) => Algebra.Operation,
  ): { transform: typeof rule } {
    return { transform: (copy, original) => {
      // The copy is new, so its EXISTS patterns are pruned in place.
      const pruned = rewriteExistenceExpressionsOf(c, copy, pruneExistencePattern);
      return !sealed.has(original) && certainlyBindsUnbindableVariable(c, pruned) ?
        createEmptyOperation(c) :
        rule(pruned, original);
    } };
  }

  const absorbSingle = pruneBy((single: Algebra.Operation & Algebra.Single, original) =>
    absorbEmptyInput(c, single, sealed.has(original)));

  return operationTransformer.transformNodeSpecific<'unsafe', Algebra.Operation>(
    operation,
    {
      // A closed list of the operation types, as the traversal also meets typed nodes outside the algebra, like the
      // wildcard of `COUNT(*)`. A pattern is no operand of its BGP, which is checked instead.
      ...Object.fromEntries(Object.values(Algebra.Types)
        .filter(type => type !== Algebra.Types.PATTERN && type !== Algebra.Types.EXPRESSION)
        .map(type => [ type, pruneBy(unchanged => unchanged) ])),
      [Algebra.Types.JOIN]: pruneBy((join: Algebra.Join) =>
        join.input.some(input => isEmptyOperation(c, input)) ? createEmptyOperation(c) : join),
      [Algebra.Types.UNION]: pruneBy((union: Algebra.Union) => withoutEmptyBranches(c, union)),
      [Algebra.Types.PROJECT]: absorbSingle,
      [Algebra.Types.EXTEND]: absorbSingle,
      [Algebra.Types.FROM]: absorbSingle,
      [Algebra.Types.DISTINCT]: absorbSingle,
      [Algebra.Types.REDUCED]: absorbSingle,
      [Algebra.Types.SLICE]: absorbSingle,
      [Algebra.Types.GRAPH]: absorbSingle,
      [Algebra.Types.ORDER_BY]: absorbSingle,
      [Algebra.Types.FILTER]: pruneBy((filter: Algebra.Filter, original) => isEmptyOperation(c, filter) ?
        createEmptyOperation(c) :
        absorbEmptyInput(c, filter, sealed.has(original))),
      // A SILENT service whose endpoint fails gives one empty solution, whatever its pattern.
      [Algebra.Types.SERVICE]: pruneBy((service: Algebra.Service, original) =>
        service.silent ? service : absorbEmptyInput(c, service, sealed.has(original))),
      [Algebra.Types.MINUS]: pruneBy((minus: Algebra.Minus) =>
        minus.input.some(input => isEmptyOperation(c, input)) ? minus.input[0] : minus),
      [Algebra.Types.LEFT_JOIN]: pruneBy((leftJoin: Algebra.LeftJoin) =>
        leftJoin.input.some(input => isEmptyOperation(c, input)) ||
        (leftJoin.expression !== undefined && isExpressionFalse(c, leftJoin.expression)) ?
          leftJoin.input[0] :
          leftJoin),
      // Only `VALUES () {}`: one with columns and no rows certainly binds them, with empty ranges.
      [Algebra.Types.VALUES]: pruneBy((values: Algebra.Values) =>
        values.bindings.length === 0 ? createEmptyOperation(c) : values),
    },
    { [Algebra.Types.EXPRESSION]: { [Algebra.ExpressionTypes.EXISTENCE]: leaveExistencePatterns }},
  );
}

/**
 * Prune the pattern of an EXISTS, which is false once its pattern is empty, or true for a NOT EXISTS.
 * @param c The context, with the solution the EXISTS is evaluated for as existence scope.
 * @param existence The EXISTS.
 * @return The EXISTS with its pattern pruned, or the term it evaluates to.
 */
function pruneExistencePattern(c: TransformationContext, existence: Algebra.ExistenceExpression): Algebra.Expression {
  const pattern = pruneEmptyOperations(c, existence.input);
  return isEmptyOperation(c, pattern) ?
    c.AF.createTermExpression(existence.not ? termTrue : termFalse) :
      { ...existence, input: pattern };
}

/**
 * Check if an operation certainly binds a variable whose range is empty, which no solution can do.
 * @param c The context to transform in.
 * @param operation The operation, whose operands are pruned.
 * @return If it has no solutions.
 */
function certainlyBindsUnbindableVariable(c: TransformationContext, operation: Algebra.Operation): boolean {
  const { cVars, vRanges } = cpMetaOf(c, operation);
  return [ ...cVars ].some(name => vRanges.neverBinds(name));
}

/**
 * Replace an operation with a single empty input by the empty operation, unless it is a solution modifier of the query.
 * @param c The context to transform in.
 * @param single The operation.
 * @param isSealed If it is a solution modifier of the query.
 * @return The empty operation, or the operation.
 */
function absorbEmptyInput<T extends Algebra.Operation & Algebra.Single>(
  c: TransformationContext,
  single: T,
  isSealed: boolean,
): T | Algebra.Union {
  return !isSealed && isEmptyOperation(c, single.input) ? createEmptyOperation(c) : single;
}

/**
 * Drop the empty operands of a UNION, as the empty operation is its identity.
 * @param c The context to transform in.
 * @param union The union.
 * @return The empty operation if every operand is empty, the one operand left, or the union of the operands left.
 */
function withoutEmptyBranches(c: TransformationContext, union: Algebra.Union): Algebra.Operation {
  const branches = union.input.filter(branch => !isEmptyOperation(c, branch));
  if (branches.length === 0) {
    return createEmptyOperation(c);
  }
  if (branches.length === 1) {
    return branches[0];
  }
  return branches.length === union.input.length ? union : { ...union, input: branches };
}
