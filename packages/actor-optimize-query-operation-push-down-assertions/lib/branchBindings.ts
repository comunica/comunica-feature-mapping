import type { AssertionFilterContext, KnownBinding, RangeSet } from '@comunica/utils-mapping';
import {
  assertionsCarriedBy,
  cpMetaOf,
  getKnownBinding,
  getKnownBindingOfTerm,
  getTermOfKnownBinding,
  outerBinding,
  unionKnownBindings,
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
  return partners.flatMap(branches => [ ...branches[0]?.keys() ?? [] ].flatMap((name): [ string, RDF.Term ][] => {
    const term = getTermOfKnownBinding(getKnownBindingOfBranches(branches, name));
    return term ? [[ name, term ]] : [];
  }));
}

/**
 * Get what every branch of a join partner binds a variable to.
 * @param branches The bindings of each branch.
 * @param name The name of the variable.
 * @return What one of the branches binds it to, or undefined if nothing is known of a branch.
 */
function getKnownBindingOfBranches(branches: JoinPartner, name: string): KnownBinding | undefined {
  return unionKnownBindings(branches.map(branch => branch.get(name)?.knownBinding));
}

/**
 * Get the bindings of the branches of an operation, read once per existence scope.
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
  switch (operation.type) {
    case Algebra.Types.UNION:
      return operation.input.flatMap(branch => getBranchBindings(c, branch));
    case Algebra.Types.FILTER: {
      const asserted = getAssertedBindings(c, operation);
      return asserted ? withBindings(getBranchBindings(c, operation.input), asserted) : [];
    }
    case Algebra.Types.EXTEND: {
      // A BIND keeps every solution of its input, and may bind its variable
      const { cVars, vRanges } = cpMetaOf(c, operation);
      const name = operation.variable.value;
      const bound = new Map(cVars.has(name) ?
          [[ name, toCertainBinding(c, name, vRanges.rangeOf(name), getKnownBinding(operation.expression)) ]] :
          []);
      return withBindings(getBranchBindings(c, operation.input), bound);
    }
    default: {
      const extended = getExtendedInput(operation);
      if (extended) {
        return restrictToVariables(getBranchBindings(c, extended.input), extended.projected);
      }
      const { cVars, vRanges } = cpMetaOf(c, operation);
      const knownBindings = getKnownBindingsOfLeaf(c, operation, cVars);
      return [ new Map([ ...cVars ].map(name =>
        [ name, toCertainBinding(c, name, vRanges.rangeOf(name), knownBindings.get(name)) ])) ];
    }
  }
}

/**
 * Add bindings to those of each branch.
 * @param branches The bindings of each branch.
 * @param added The bindings to add, which replace those of the same variables.
 * @return The bindings of each branch with those added, the same if none are.
 */
function withBindings(branches: JoinPartner, added: BranchBindings): JoinPartner {
  return added.size === 0 ? branches : branches.map(branch => new Map([ ...branch, ...added ]));
}

/**
 * Get what an operation without branches of its own binds its variables to: a VALUES one of the terms of its rows, and
 * a join what one of its operands binds them to, preferring one term.
 * @param c The context, with the bindings of each branch read so far.
 * @param operation The operation.
 * @param names The variables it certainly binds.
 * @return Per variable that something is known of, what the operation binds it to.
 */
function getKnownBindingsOfLeaf(
  c: BranchBindingsContext,
  operation: Algebra.Operation,
  names: ReadonlySet<string>,
): Map<string, KnownBinding> {
  let knownBindingOf: (name: string) => KnownBinding | undefined;
  if (operation.type === Algebra.Types.VALUES) {
    // Within an EXISTS, it also certainly binds the variables of the solution, which its rows do not hold
    knownBindingOf = name => unionKnownBindings(operation.bindings.map(row =>
      name in row ? getKnownBindingOfTerm(row[name]) : undefined));
  } else if (operation.type === Algebra.Types.JOIN) {
    const partners = toJoinPartners(c, operation);
    knownBindingOf = (name) => {
      const knownBindings = partners.map(branches => getKnownBindingOfBranches(branches, name))
        .filter(knownBinding => knownBinding !== undefined);
      return knownBindings.find(knownBinding => getTermOfKnownBinding(knownBinding)) ?? knownBindings[0];
    };
  } else {
    return new Map();
  }
  return new Map([ ...names ].flatMap((name) => {
    const knownBinding = knownBindingOf(name);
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
