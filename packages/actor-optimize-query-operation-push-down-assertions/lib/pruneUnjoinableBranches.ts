import type { KnownBinding, RangeSet, TransformationContext } from '@comunica/utils-mapping';
import {
  cpMetaOf,
  createFilterFalse,
  getInputs,
  getKnownBindings,
  isFilterFalse,
  knownBindingsMayBeEqual,
  outerBinding,
  withInputs,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';

/**
 * @fileoverview Top-down, each operation learns its join partners: the other operands of a join, and the left operand
 * of an OPTIONAL or MINUS for its right operand. A union branch or join operand that never joins with a partner becomes
 * FILTER(false), which prune-empty-operations removes.
 */

/**
 * What every solution of a branch binds a variable to.
 */
interface CertainBinding {
  /** The term types it may bind the variable to. */
  termTypes: RangeSet;
  /** What it is known to bind the variable to, if anything. */
  knownBinding: KnownBinding | undefined;
}

/**
 * What a branch binds: per variable that its every solution binds, what it binds it to.
 */
type BranchBindings = ReadonlyMap<string, CertainBinding>;

/**
 * The bindings of each branch of an operation that is joined with: each of its solutions comes from one branch.
 */
type JoinPartner = BranchBindings[];

/**
 * The context of the pass, with the bindings of each branch it read, and whether the known bindings it compared may be
 * equal, as word equations are costly.
 */
type PruneContext = TransformationContext & {
  branchBindings: WeakMap<Algebra.Operation, JoinPartner>;
  knownBindingsEqualities: WeakMap<KnownBinding, WeakMap<KnownBinding, boolean>>;
};

/**
 * Replace each union branch and join operand that never joins with a join partner by FILTER(false).
 * @param c The context, with the binding analysis.
 * @param operation The operation.
 * @return The operation without the branches that never join, the same object if it has none.
 */
export function pruneUnjoinableBranches(c: TransformationContext, operation: Algebra.Operation): Algebra.Operation {
  return pruneWithPartners(
    { ...c, branchBindings: new WeakMap(), knownBindingsEqualities: new WeakMap() },
    operation,
    [],
  );
}

/**
 * Prune an operation whose every solution must join with a solution of each join partner to reach the result.
 * @param c The context of the pass.
 * @param operation The operation.
 * @param partners Its join partners.
 * @return The pruned operation, the same object if nothing is pruned.
 */
function pruneWithPartners(c: PruneContext, operation: Algebra.Operation, partners: JoinPartner[]): Algebra.Operation {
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
 * @param c The context of the pass.
 * @param operation The union branch or join operand.
 * @param partners Its join partners.
 * @return The pruned operation.
 */
function pruneBranch(c: PruneContext, operation: Algebra.Operation, partners: JoinPartner[]): Algebra.Operation {
  if (partners.length === 0) {
    return pruneWithPartners(c, operation, partners);
  }
  const branches = getBranchBindings(c, operation);
  if (branches.length === 0) {
    return operation;
  }
  const neverJoins = branches.every(branch =>
    partners.some(partner => partner.every(partnerBranch => !mayBeCompatible(c, branch, partnerBranch))));
  return neverJoins ? createFilterFalse(c, operation) : pruneWithPartners(c, operation, partners);
}

/**
 * Check if a solution of one branch may be compatible with a solution of another, by the variables both certainly bind.
 * @param c The context of the pass.
 * @param branch The bindings of a branch.
 * @param other The bindings of another branch.
 * @return False if both bind a variable to terms of other term types, or to terms that are never the same.
 */
function mayBeCompatible(c: PruneContext, branch: BranchBindings, other: BranchBindings): boolean {
  for (const [ name, binding ] of branch) {
    const otherBinding = other.get(name);
    if (otherBinding && (binding.termTypes.meet(otherBinding.termTypes).size === 0 ||
      !knownBindingsMayBeEqualOnce(c, binding.knownBinding, otherBinding.knownBinding))) {
      return false;
    }
  }
  return true;
}

/**
 * Check if two values may be the same term, by what they are known to be bound to, once per pass for two bindings.
 * @param c The context of the pass.
 * @param left What one value is known to be bound to, if anything.
 * @param right What another value is known to be bound to, if anything.
 * @return False if both are known, and never the same term; true otherwise.
 */
function knownBindingsMayBeEqualOnce(
  c: PruneContext,
  left: KnownBinding | undefined,
  right: KnownBinding | undefined,
): boolean {
  if (!left || !right) {
    return true;
  }
  let equalities = c.knownBindingsEqualities.get(left);
  if (!equalities) {
    equalities = new WeakMap();
    c.knownBindingsEqualities.set(left, equalities);
  }
  let mayBeEqual = equalities.get(right);
  if (mayBeEqual === undefined) {
    mayBeEqual = knownBindingsMayBeEqual(left, right);
    equalities.set(right, mayBeEqual);
  }
  return mayBeEqual;
}

/**
 * Get the join partners that an operation gives the operations it is joined with: itself, or each operand of a join.
 * @param c The context of the pass.
 * @param operation The operation.
 * @return The join partners whose solutions each solution of the operation extends.
 */
function toJoinPartners(c: PruneContext, operation: Algebra.Operation): JoinPartner[] {
  if (operation.type === Algebra.Types.JOIN) {
    return operation.input.flatMap(operand => toJoinPartners(c, operand));
  }
  const extended = getExtendedInput(operation);
  return extended ?
    toJoinPartners(c, extended.input).map(partner => restrictToVariables(partner, extended.projected)) :
      [ getBranchBindings(c, operation) ];
}

/**
 * Get the bindings of the branches of an operation, those of the union below it if any, once per pass.
 * @param c The context of the pass.
 * @param operation The operation.
 * @return The bindings of each branch, none if it has no solutions.
 */
function getBranchBindings(c: PruneContext, operation: Algebra.Operation): JoinPartner {
  let branches = c.branchBindings.get(operation);
  if (!branches) {
    branches = readBranchBindings(c, operation);
    c.branchBindings.set(operation, branches);
  }
  return branches;
}

/**
 * Read the bindings of the branches of an operation.
 * @param c The context of the pass.
 * @param operation The operation.
 * @return The bindings of each branch, none if it has no solutions.
 */
function readBranchBindings(c: PruneContext, operation: Algebra.Operation): JoinPartner {
  if (operation.type === Algebra.Types.UNION) {
    return operation.input.flatMap(branch => getBranchBindings(c, branch));
  }
  if (isFilterFalse(c, operation)) {
    return [];
  }
  const extended = getExtendedInput(operation);
  if (extended) {
    return restrictToVariables(getBranchBindings(c, extended.input), extended.projected);
  }
  const { cVars, vRanges } = cpMetaOf(c, operation);
  const knownBindings = getKnownBindings(operation);
  // In the pattern of an EXISTS, a variable of the solution it is evaluated for keeps that value, whatever a BIND says
  const knownBindingOf = (name: string): KnownBinding | undefined =>
    outerBinding(c.existenceScope, name) === 'none' ? knownBindings.get(name) : undefined;
  return [ new Map([ ...cVars ].map(name =>
    [ name, { termTypes: vRanges.rangeOf(name), knownBinding: knownBindingOf(name) }])) ];
}

/**
 * Get the input whose solutions each solution of an operation extends: that of a projection, FILTER or solution
 * modifier, or the left operand of an OPTIONAL or MINUS.
 * @param operation The operation.
 * @return The input, with the variables that a projection keeps, or undefined for another operation.
 */
function getExtendedInput(operation: Algebra.Operation):
  { input: Algebra.Operation; projected?: RDF.Variable[] } | undefined {
  switch (operation.type) {
    case Algebra.Types.PROJECT:
      return { input: operation.input, projected: operation.variables };
    case Algebra.Types.FILTER:
    case Algebra.Types.DISTINCT:
    case Algebra.Types.REDUCED:
    case Algebra.Types.ORDER_BY:
    case Algebra.Types.SLICE:
      return { input: operation.input };
    case Algebra.Types.LEFT_JOIN:
    case Algebra.Types.MINUS:
      return { input: operation.input[0] };
    default:
      return undefined;
  }
}

/**
 * Keep the bindings of the variables that a projection keeps, as the others are other variables above it.
 * @param branches The bindings of branches.
 * @param projected The projected variables, or undefined to keep all.
 * @return The bindings of those variables.
 */
function restrictToVariables(branches: JoinPartner, projected: RDF.Variable[] | undefined): JoinPartner {
  if (!projected) {
    return branches;
  }
  const names = new Set(projected.map(variable => variable.value));
  return branches.map(branch => new Map([ ...branch ].filter(([ name ]) => names.has(name))));
}
