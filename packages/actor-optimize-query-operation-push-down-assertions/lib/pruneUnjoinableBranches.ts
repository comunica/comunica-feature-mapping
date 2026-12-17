import { createFilterFalse, getInputs, knownBindingsMayBeEqual, withInputs } from '@comunica/utils-mapping';
import { Algebra } from '@traqula/algebra-transformations-1-2';
import type { BranchBindings, BranchBindingsContext, JoinPartner } from './branchBindings';
import { getBranchBindings, restrictToVariables, toJoinPartners } from './branchBindings';

/**
 * @fileoverview Top-down, each operation learns its join partners: the other operands of a join, and the left operand
 * of an OPTIONAL or MINUS for its right operand. A union branch or join operand that never joins with a partner becomes
 * FILTER(false), which prune-empty-operations removes.
 */

/**
 * Replace each union branch and join operand that never joins with a join partner by FILTER(false).
 * @param c The context, with the bindings of each branch read so far.
 * @param operation The operation.
 * @return The operation without the branches that never join, the same object if it has none.
 */
export function pruneUnjoinableBranches(c: BranchBindingsContext, operation: Algebra.Operation): Algebra.Operation {
  return pruneWithPartners(c, operation, []);
}

/**
 * Prune an operation whose every solution must join with a solution of each join partner to reach the result.
 * @param c The context, with the bindings of each branch read so far.
 * @param operation The operation.
 * @param partners Its join partners.
 * @return The pruned operation, the same object if nothing is pruned.
 */
function pruneWithPartners(
  c: BranchBindingsContext,
  operation: Algebra.Operation,
  partners: JoinPartner[],
): Algebra.Operation {
  switch (operation.type) {
    case Algebra.Types.UNION:
      return withInputs(operation, operation.input.map(branch => pruneBranch(c, branch, partners)));
    case Algebra.Types.JOIN: {
      const partnersPerOperand = operation.input.map(operand => toJoinPartners(c, operand));
      const pruned = withInputs(operation, operation.input.map((operand, index) => pruneBranch(c, operand, [
        ...partners,
        ...partnersPerOperand.filter((_, otherIndex) => otherIndex !== index).flat(),
      ])));
      // An operand that lost branches may no longer join with the branches of another
      return pruned === operation ? operation : pruneWithPartners(c, pruned, partners);
    }
    case Algebra.Types.LEFT_JOIN:
    case Algebra.Types.MINUS: {
      // The right operand only extends or removes the left solutions it joins with, so it has no partners above
      const left = pruneWithPartners(c, operation.input[0], partners);
      return withInputs(operation, [ left, pruneBranch(c, operation.input[1], toJoinPartners(c, left)) ]);
    }
    case Algebra.Types.PROJECT: {
      const projectedPartners = partners.map(partner => restrictToVariables(partner, operation.variables));
      return withInputs(operation, [ pruneWithPartners(c, operation.input, projectedPartners) ]);
    }
    case Algebra.Types.EXTEND:
    case Algebra.Types.FILTER:
    case Algebra.Types.DISTINCT:
    case Algebra.Types.REDUCED:
    case Algebra.Types.ORDER_BY:
      return withInputs(operation, [ pruneWithPartners(c, operation.input, partners) ]);
    // A SERVICE sends its pattern to its endpoint as it is
    case Algebra.Types.SERVICE:
      return operation;
    default:
      // The solutions of a SLICE or GROUP depend on all those of its input, which therefore has no join partners
      return 'input' in operation ?
        withInputs(operation, getInputs(operation).map(input => pruneWithPartners(c, input, []))) :
        operation;
  }
}

/**
 * Replace a union branch or join operand by FILTER(false) if it never joins with a join partner, or else prune it.
 * @param c The context, with the bindings of each branch read so far.
 * @param operation The union branch or join operand.
 * @param partners Its join partners.
 * @return The pruned operation.
 */
function pruneBranch(
  c: BranchBindingsContext,
  operation: Algebra.Operation,
  partners: JoinPartner[],
): Algebra.Operation {
  if (partners.length === 0) {
    return pruneWithPartners(c, operation, partners);
  }
  const branches = getBranchBindings(c, operation);
  if (branches.length === 0) {
    return operation;
  }
  const neverJoins = branches.every(branch =>
    partners.some(partner => partner.every(partnerBranch => !mayBeCompatible(branch, partnerBranch))));
  return neverJoins ? createFilterFalse(c, operation) : pruneWithPartners(c, operation, partners);
}

/**
 * Check if a solution of one branch may be compatible with a solution of another, by the variables both certainly bind.
 * @param branch The bindings of a branch.
 * @param other The bindings of another branch.
 * @return False if both bind a variable to terms of other term types, or to terms that are never the same.
 */
function mayBeCompatible(branch: BranchBindings, other: BranchBindings): boolean {
  for (const [ name, binding ] of branch) {
    const otherBinding = other.get(name);
    if (otherBinding && (binding.termTypes.meet(otherBinding.termTypes).size === 0 ||
      !knownBindingsMayBeEqual(binding.knownBinding, otherBinding.knownBinding))) {
      return false;
    }
  }
  return true;
}
