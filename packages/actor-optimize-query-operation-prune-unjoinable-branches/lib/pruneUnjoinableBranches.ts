import type { KnownBinding, TransformationContext } from '@comunica/utils-mapping';
import {
  cpMetaOf,
  createFilterFalse,
  getKnownBindings,
  isFilterFalse,
  knownBindingsMayBeEqual,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';

/**
 * @fileoverview Top-down, each operation learns its join partners: the operations whose solutions each of its
 * solutions must be compatible with to reach the result. Those are the other operands of a join, and the left operand
 * of an OPTIONAL or MINUS for its right operand, which only extends or removes the left solutions it joins with.
 * A union branch or join operand that is never compatible with any solution of one of its join partners is replaced by
 * FILTER(false), which prune-empty-operations removes.
 * Two solutions are never compatible if both certainly bind a variable, to terms of other term types or to terms that
 * are known to differ, such as IRIs of templates whose fixed text differs.
 */

/**
 * What every solution of one branch binds a variable to.
 */
interface CertainBinding {
  /** The term types it may bind the variable to. */
  termTypes: ReadonlySet<RDF.Term['termType']>;
  /** What it is known to bind the variable to, if anything. */
  knownBinding: KnownBinding | undefined;
}

/**
 * What one branch of an operation binds: per variable that its every solution binds, what it binds it to.
 */
type BranchBindings = ReadonlyMap<string, CertainBinding>;

/**
 * The bindings of each branch of a join partner: every solution of the partner comes from one of its branches.
 */
type JoinPartner = BranchBindings[];

/**
 * The operations whose solutions are some of those of their input, with the same variables.
 */
const SOLUTION_SUBSET_TYPES: ReadonlySet<string> = new Set([
  Algebra.Types.FILTER,
  Algebra.Types.DISTINCT,
  Algebra.Types.REDUCED,
  Algebra.Types.ORDER_BY,
  Algebra.Types.SLICE,
]);

/**
 * Replace each union branch and join operand that never joins with a join partner by FILTER(false).
 * @param c The context, with the binding analysis.
 * @param operation The operation.
 * @param partners The join partners of the operation, as the operations above give them.
 * @return The operation without its branches that never join, the same object if it has none.
 */
export function pruneUnjoinableBranches(
  c: TransformationContext,
  operation: Algebra.Operation,
  partners: JoinPartner[] = [],
): Algebra.Operation {
  switch (operation.type) {
    case Algebra.Types.UNION:
      return withInputs(operation, operation.input.map(branch => pruneBranch(c, branch, partners)));
    case Algebra.Types.JOIN:
      return withInputs(operation, pruneOperands(c, operation.input, partners));
    case Algebra.Types.LEFT_JOIN:
    case Algebra.Types.MINUS: {
      // The right operand only extends or removes the left solutions it is compatible with, so whether the left
      // solutions join with the partners above does not depend on it
      const left = pruneUnjoinableBranches(c, operation.input[0], partners);
      return withInputs(operation, [ left, pruneBranch(c, operation.input[1], getJoinPartners(c, left)) ]);
    }
    case Algebra.Types.PROJECT: {
      // A variable that is not projected is another one than the variable of that name above
      const projectedPartners = partners.map(partner => restrictToVariables(partner, operation.variables));
      return withInputs(operation, [ pruneUnjoinableBranches(c, operation.input, projectedPartners) ]);
    }
    case Algebra.Types.EXTEND:
    case Algebra.Types.FILTER:
    case Algebra.Types.DISTINCT:
    case Algebra.Types.REDUCED:
    case Algebra.Types.ORDER_BY:
      return withInputs(operation, [ pruneUnjoinableBranches(c, operation.input, partners) ]);
    // A SERVICE sends its pattern to its endpoint as it is
    case Algebra.Types.SERVICE:
      return operation;
    default:
      // The solutions of a SLICE or GROUP depend on all those of its input, which therefore has no join partners
      return 'input' in operation ?
        withInputs(operation, getInputs(operation).map(input => pruneUnjoinableBranches(c, input, []))) :
        operation;
  }
}

/**
 * Prune the operands of a join, each with the other operands as join partners, until no operand changes, as an
 * operand that loses branches may no longer join with the branches of another.
 * @param c The context, with the binding analysis.
 * @param operands The operands of the join.
 * @param partners The join partners of the join.
 * @return The pruned operands.
 */
function pruneOperands(
  c: TransformationContext,
  operands: Algebra.Operation[],
  partners: JoinPartner[],
): Algebra.Operation[] {
  let pruned = operands;
  let previous: Algebra.Operation[];
  do {
    previous = pruned;
    const partnersPerOperand = previous.map(operand => getJoinPartners(c, operand));
    pruned = previous.map((operand, index) => pruneBranch(c, operand, [
      ...partners,
      ...partnersPerOperand.flatMap((operandPartners, otherIndex) => otherIndex === index ? [] : operandPartners),
    ]));
  } while (pruned.some((operand, index) => operand !== previous[index]));
  return pruned;
}

/**
 * Replace a union branch or join operand by FILTER(false) if it never joins with a join partner, or else prune it.
 * @param c The context, with the binding analysis.
 * @param operation The union branch or join operand.
 * @param partners Its join partners.
 * @return The pruned operation.
 */
function pruneBranch(
  c: TransformationContext,
  operation: Algebra.Operation,
  partners: JoinPartner[],
): Algebra.Operation {
  if (isFilterFalse(c, operation)) {
    return operation;
  }
  const branches = getBranchBindings(c, operation);
  const neverJoins = branches.length > 0 &&
    branches.every(branch => partners.some(partner => partner.every(other => !mayBeCompatible(branch, other))));
  return neverJoins ? createFilterFalse(c, operation) : pruneUnjoinableBranches(c, operation, partners);
}

/**
 * Check if a solution of one branch may be compatible with a solution of another, by the variables both certainly bind.
 * @param branch The bindings of a branch.
 * @param other The bindings of another branch.
 * @return False if both bind a variable to terms of other term types, or to terms that are never the same.
 */
function mayBeCompatible(branch: BranchBindings, other: BranchBindings): boolean {
  return [ ...branch ].every(([ name, binding ]) => {
    const otherBinding = other.get(name);
    return !otherBinding || (
      [ ...binding.termTypes ].some(termType => otherBinding.termTypes.has(termType)) &&
      knownBindingsMayBeEqual(binding.knownBinding, otherBinding.knownBinding)
    );
  });
}

/**
 * Get the join partners that an operation is to the operations it joins with: each of its solutions extends a solution
 * of every operand of a join, and of the left operand of an OPTIONAL or MINUS.
 * @param c The context, with the binding analysis.
 * @param operation The operation.
 * @return The join partners whose solutions each solution of the operation extends.
 */
function getJoinPartners(c: TransformationContext, operation: Algebra.Operation): JoinPartner[] {
  if (operation.type === Algebra.Types.JOIN) {
    return operation.input.flatMap(operand => getJoinPartners(c, operand));
  }
  if (operation.type === Algebra.Types.LEFT_JOIN || operation.type === Algebra.Types.MINUS) {
    return getJoinPartners(c, operation.input[0]);
  }
  if (operation.type === Algebra.Types.PROJECT) {
    return getJoinPartners(c, operation.input).map(partner => restrictToVariables(partner, operation.variables));
  }
  if (SOLUTION_SUBSET_TYPES.has(operation.type)) {
    return getJoinPartners(c, (<Algebra.Single> operation).input);
  }
  return [ getBranchBindings(c, operation) ];
}

/**
 * Get the bindings of the branches of an operation: those of the union it gives some solutions of, or else its own.
 * @param c The context, with the binding analysis.
 * @param operation The operation.
 * @return The bindings of each branch, none if it has no solutions.
 */
function getBranchBindings(c: TransformationContext, operation: Algebra.Operation): BranchBindings[] {
  if (operation.type === Algebra.Types.UNION) {
    return operation.input.flatMap(branch => getBranchBindings(c, branch));
  }
  if (isFilterFalse(c, operation)) {
    return [];
  }
  if (operation.type === Algebra.Types.LEFT_JOIN || operation.type === Algebra.Types.MINUS) {
    // A solution extends a left solution
    return getBranchBindings(c, operation.input[0]);
  }
  if (operation.type === Algebra.Types.PROJECT) {
    return restrictToVariables(getBranchBindings(c, operation.input), operation.variables);
  }
  if (SOLUTION_SUBSET_TYPES.has(operation.type)) {
    return getBranchBindings(c, (<Algebra.Single> operation).input);
  }
  const { cVars, vRanges } = cpMetaOf(c, operation);
  const knownBindings = getKnownBindings(operation);
  return [ new Map([ ...cVars ].map(name =>
    [ name, { termTypes: vRanges.rangeOf(name), knownBinding: knownBindings.get(name) }])) ];
}

/**
 * Keep the bindings of the variables that a projection keeps.
 * @param branches The bindings of branches.
 * @param variables The projected variables.
 * @return The bindings of those variables.
 */
function restrictToVariables(branches: BranchBindings[], variables: RDF.Variable[]): BranchBindings[] {
  return branches.map(branch => new Map(variables.flatMap((variable) => {
    const binding = branch.get(variable.value);
    return binding ? [[ variable.value, binding ]] : [];
  })));
}

/**
 * Get the inputs of an operation.
 * @param operation An operation with one or more inputs.
 * @return Its inputs.
 */
function getInputs(operation: Algebra.Single | Algebra.Multi): Algebra.Operation[] {
  return [ operation.input ].flat();
}

/**
 * Give an operation other inputs.
 * @param operation An operation with one or more inputs.
 * @param inputs Its new inputs, in order.
 * @return The operation itself if they are its inputs, or else a copy with them.
 */
function withInputs<T extends Algebra.Single | Algebra.Multi>(operation: T, inputs: Algebra.Operation[]): T {
  const current = getInputs(operation);
  if (inputs.every((input, index) => input === current[index])) {
    return operation;
  }
  return { ...operation, input: Array.isArray(operation.input) ? inputs : inputs[0] };
}
