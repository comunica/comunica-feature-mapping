import type { KnownBinding, RangeSet, TransformationContext } from '@comunica/utils-mapping';
import {
  cpMetaOf,
  getKnownBindings,
  getTermOfKnownBinding,
  isFilterFalse,
  outerBinding,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';

/**
 * @fileoverview What the branches of an operation certainly bind its variables to, which decides what it joins with.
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
export type BranchBindings = ReadonlyMap<string, CertainBinding>;

/**
 * The bindings of each branch of an operation that is joined with: each of its solutions comes from one branch.
 */
export type JoinPartner = BranchBindings[];

/**
 * A context that caches the bindings of each branch it read, for the length of a pass.
 */
export type BranchBindingsContext = TransformationContext & {
  branchBindings: WeakMap<Algebra.Operation, JoinPartner>;
};

/**
 * Get the join partners that an operation gives the operations it is joined with: itself, or each operand of a join.
 * @param c The context, with the bindings of each branch read so far.
 * @param operation The operation.
 * @return The join partners whose solutions each solution of the operation extends.
 */
export function toJoinPartners(c: BranchBindingsContext, operation: Algebra.Operation): JoinPartner[] {
  if (operation.type === Algebra.Types.JOIN) {
    return operation.input.flatMap(operand => toJoinPartners(c, operand));
  }
  // An empty operation has no branches, whatever its input binds
  const extended = isFilterFalse(c, operation) ? undefined : getExtendedInput(operation);
  return extended ?
    toJoinPartners(c, extended.input).map(partner => restrictToVariables(partner, extended.projected)) :
      [ getBranchBindings(c, operation) ];
}

/**
 * Get the join partners of each operand of a join: the other operands.
 * @param c The context, with the bindings of each branch read so far.
 * @param join The join.
 * @return Per operand, its join partners.
 */
export function getPartnersOfOperands(c: BranchBindingsContext, join: Algebra.Join): JoinPartner[][] {
  const partnersPerOperand = join.input.map(operand => toJoinPartners(c, operand));
  return partnersPerOperand.map((_, index) =>
    partnersPerOperand.filter((__, otherIndex) => otherIndex !== index).flat());
}

/**
 * Get the terms that the join partners bind variables to in every branch.
 * @param partners The join partners.
 * @return Each variable with the term that one of the partners binds it to, once per partner.
 */
export function getConstantBindings(partners: JoinPartner[]): [ string, RDF.Term ][] {
  return partners.flatMap(getConstantBindingsOfBranches);
}

/**
 * Get the terms that every branch of a join partner binds variables to.
 * @param branches The bindings of each branch.
 * @return Per variable, the term; none if there are no branches.
 */
function getConstantBindingsOfBranches(branches: JoinPartner): [ string, RDF.Term ][] {
  const termOf = (branch: BranchBindings, name: string): RDF.Term | undefined =>
    getTermOfKnownBinding(branch.get(name)?.knownBinding);
  return [ ...branches[0]?.keys() ?? [] ].flatMap((name) => {
    const term = termOf(branches[0], name);
    return term && branches.every(branch => termOf(branch, name)?.equals(term)) ? [[ name, term ]] : [];
  });
}

/**
 * Get the bindings of the branches of an operation, those of the union below it if any, once per pass.
 * @param c The context, with the bindings of each branch read so far.
 * @param operation The operation.
 * @return The bindings of each branch, none if it has no solutions.
 */
export function getBranchBindings(c: BranchBindingsContext, operation: Algebra.Operation): JoinPartner {
  let branches = c.branchBindings.get(operation);
  if (!branches) {
    branches = readBranchBindings(c, operation);
    c.branchBindings.set(operation, branches);
  }
  return branches;
}

/**
 * Read the bindings of the branches of an operation.
 * @param c The context, with the bindings of each branch read so far.
 * @param operation The operation.
 * @return The bindings of each branch, none if it has no solutions.
 */
function readBranchBindings(c: BranchBindingsContext, operation: Algebra.Operation): JoinPartner {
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
export function restrictToVariables(branches: JoinPartner, projected: RDF.Variable[] | undefined): JoinPartner {
  if (!projected) {
    return branches;
  }
  const names = new Set(projected.map(variable => variable.value));
  return branches.map(branch => new Map([ ...branch ].filter(([ name ]) => names.has(name))));
}
