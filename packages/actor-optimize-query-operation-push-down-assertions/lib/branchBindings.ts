import type { AssertionFilterContext, KnownBinding, RangeSet } from '@comunica/utils-mapping';
import {
  assertionsCarriedBy,
  cpMetaOf,
  getKnownBinding,
  getKnownBindingOfTerm,
  getKnownBindingOfTerms,
  getKnownBindings,
  getTermOfKnownBinding,
  outerBinding,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';

/**
 * @fileoverview What the branches of an operation certainly bind its variables to, which decides what it joins with,
 * and the terms it shares with the operations it is joined with.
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
 * The context of a pass, with the bindings of each branch read in its existence scope.
 */
export type BranchBindingsContext = AssertionFilterContext & {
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
  if (operation.type === Algebra.Types.FILTER) {
    // Its own branches hold the terms its condition asserts, and are none if it has no solutions, whatever its input
    const branches = getBranchBindings(c, operation);
    return branches.length === 0 ? [ branches ] : [ ...toJoinPartners(c, operation.input), branches ];
  }
  const extended = getExtendedInput(operation);
  return extended ?
    toJoinPartners(c, extended.input).map(partner => restrictToVariables(partner, extended.projected)) :
      [ getBranchBindings(c, operation) ];
}

/**
 * Get the join partners of each input of a join, OPTIONAL or MINUS: the other operands of a join, and the left operand
 * for the right one of an OPTIONAL or MINUS, which only extends or removes the left solutions it joins with.
 * @param c The context, with the bindings of each branch read so far.
 * @param operation The join, OPTIONAL or MINUS.
 * @return Per input, its join partners.
 */
export function getPartnersOfInputs(
  c: BranchBindingsContext,
  operation: Algebra.Join | Algebra.LeftJoin | Algebra.Minus,
): JoinPartner[][] {
  if (operation.type !== Algebra.Types.JOIN) {
    return [[], toJoinPartners(c, operation.input[0]) ];
  }
  const partnersPerOperand = operation.input.map(operand => toJoinPartners(c, operand));
  return partnersPerOperand.map((_, index) =>
    partnersPerOperand.filter((__, otherIndex) => otherIndex !== index).flat());
}

/**
 * Get the terms that the join partners bind variables to in every branch.
 * @param partners The join partners.
 * @return Each variable with the term that one of the partners binds it to, once per partner.
 */
export function getConstantBindings(partners: JoinPartner[]): [ string, RDF.Term ][] {
  const termOf = (branch: BranchBindings, name: string): RDF.Term | undefined =>
    getTermOfKnownBinding(branch.get(name)?.knownBinding);
  return partners.flatMap(branches => [ ...branches[0]?.keys() ?? [] ].flatMap((name): [ string, RDF.Term ][] => {
    const term = termOf(branches[0], name);
    return term && branches.every(branch => termOf(branch, name)?.equals(term)) ? [[ name, term ]] : [];
  }));
}

/**
 * Get the bindings of the branches of an operation, those of the union below it if any, once per existence scope.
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
  if (operation.type === Algebra.Types.FILTER) {
    const asserted = getAssertedBindings(c, operation);
    if (!asserted) {
      return [];
    }
    const branches = getBranchBindings(c, operation.input);
    return asserted.size === 0 ? branches : branches.map(branch => new Map([ ...branch, ...asserted ]));
  }
  const extended = getExtendedInput(operation);
  if (extended) {
    return restrictToVariables(getBranchBindings(c, extended.input), extended.projected);
  }
  const { cVars, vRanges } = cpMetaOf(c, operation);
  if (operation.type === Algebra.Types.EXTEND) {
    // A BIND keeps every solution of its input, and may bind its variable
    const name = operation.variable.value;
    const bound: [ string, CertainBinding ][] = cVars.has(name) ?
        [[ name, toCertainBinding(c, name, vRanges.rangeOf(name), getKnownBinding(operation.expression)) ]] :
        [];
    return getBranchBindings(c, operation.input).map(branch => new Map([ ...branch, ...bound ]));
  }
  const knownBindings = operation.type === Algebra.Types.VALUES ?
    getKnownBindingsOfRows(operation) :
    getKnownBindings(operation);
  // An operand of a join that binds a variable to a term in every solution fixes it, whatever another operand binds
  const constants = new Map(operation.type === Algebra.Types.JOIN ?
    getConstantBindings(toJoinPartners(c, operation)) :
      []);
  return [ new Map([ ...cVars ].map((name) => {
    const constant = constants.get(name);
    const knownBinding = constant ? getKnownBindingOfTerm(constant) : knownBindings.get(name);
    return [ name, toCertainBinding(c, name, vRanges.rangeOf(name), knownBinding) ];
  })) ];
}

/**
 * Get what a VALUES binds its variables to: one of the terms its rows hold.
 * @param values The VALUES.
 * @return Per variable that something is known of, what it binds it to.
 */
function getKnownBindingsOfRows(values: Algebra.Values): Map<string, KnownBinding> {
  return new Map(values.variables.flatMap(({ value: name }) => {
    const knownBinding = getKnownBindingOfTerms(values.bindings.flatMap(row => row[name] ?? []));
    return knownBinding ? [[ name, knownBinding ]] : [];
  }));
}

/**
 * Get what every solution of a filter binds the variables to that its condition asserts to be a term.
 * @param c The context, with what each filter carries.
 * @param filter The filter.
 * @return Per such variable, what it binds it to, or undefined if the filter has no solutions.
 */
function getAssertedBindings(c: BranchBindingsContext, filter: Algebra.Filter): BranchBindings | undefined {
  const carried = assertionsCarriedBy(c, filter);
  if (carried?.contradictory) {
    return undefined;
  }
  const { vRanges } = cpMetaOf(c, filter);
  return new Map([ ...carried?.assertions.rebuildingSubstitution() ?? [] ].flatMap(([ name, term ]) => {
    const knownBinding = getKnownBindingOfTerm(term);
    return knownBinding ? [[ name, toCertainBinding(c, name, vRanges.rangeOf(name), knownBinding) ]] : [];
  }));
}

/**
 * Get what a branch binds a variable to, without what it is known to be for a variable of the solution of the EXISTS
 * the branch is in, which keeps that value whatever a BIND says.
 * @param c The context, with the solution of the EXISTS.
 * @param name The name of the variable.
 * @param termTypes The term types the branch may bind it to.
 * @param knownBinding What the branch is known to bind it to, if anything.
 * @return What the branch binds the variable to.
 */
function toCertainBinding(
  c: BranchBindingsContext,
  name: string,
  termTypes: RangeSet,
  knownBinding: KnownBinding | undefined,
): CertainBinding {
  return { termTypes, knownBinding: outerBinding(c.existenceScope, name) === 'none' ? knownBinding : undefined };
}

/**
 * Get the input whose solutions each solution of an operation extends: that of a projection or solution modifier, or
 * the left operand of an OPTIONAL or MINUS.
 * @param operation The operation.
 * @return The input, with the variables that a projection keeps, or undefined for another operation.
 */
function getExtendedInput(operation: Algebra.Operation):
  { input: Algebra.Operation; projected?: RDF.Variable[] } | undefined {
  switch (operation.type) {
    case Algebra.Types.PROJECT:
      return { input: operation.input, projected: operation.variables };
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
