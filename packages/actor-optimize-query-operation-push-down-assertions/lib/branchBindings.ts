import type { AssertionFilterContext, KnownBinding, RangeSet } from '@comunica/utils-mapping';
import {
  assertionsCarriedBy,
  BindingClusterSet,
  collectVariableNames,
  cpMetaOf,
  DF,
  getKnownBindingOfTerm,
  getKnownBindings,
  getTermOfKnownBinding,
  isStableExpression,
  outerBinding,
  splitConjunction,
  unionKnownBindings,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';

/**
 * @fileoverview What the branches of an operation certainly bind its variables to, which decides what it joins with,
 * and the terms it shares with the operations it is joined with.
 */

/**
 * What a branch binds the variables to that its every solution binds.
 */
export interface BranchBindings {
  /** The term types it may bind each of those variables to. */
  termTypes: ReadonlyMap<string, RangeSet>;
  /** The groups of variables that it binds to the same term, with what it is known to bind them to. */
  groups: BindingClusterSet;
}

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
  return partners.flatMap(branches =>
    [ ...branches[0]?.termTypes.keys() ?? [] ].flatMap((name): [ string, RDF.Term ][] => {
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
  return unionKnownBindings(branches.map(branch => branch.termTypes.has(name) ?
    branch.groups.knownBindingOf(name) :
    undefined));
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
    case Algebra.Types.FILTER:
      return assertionsCarriedBy(c, operation)?.contradictory ?
          [] :
        extendBranches(c, operation, (groups, termTypes) => equateByCondition(c, operation, groups, termTypes));
    case Algebra.Types.EXTEND:
      return extendBranches(c, operation, (groups, termTypes) => {
        const { variable, expression } = operation;
        // It certainly binds its variable where its expression is a stable one of variables that are certainly bound.
        // Otherwise, an operation above may still bind the variable where it is unbound here.
        if (termTypes.has(variable.value) && !isOuterVariable(c, variable.value)) {
          groups.bind(variable, expression);
        }
      });
    default: {
      const extended = getExtendedInput(operation);
      if (extended) {
        return restrictToVariables(getBranchBindings(c, extended.input), extended.projected);
      }
      const { cVars, vRanges } = cpMetaOf(c, operation);
      const groups = new BindingClusterSet(c);
      const knownBindingOf = readKnownBindingsOfLeaf(c, operation);
      for (const name of cVars) {
        if (!isOuterVariable(c, name)) {
          groups.assertKnownBinding(name, knownBindingOf(name));
        }
      }
      return [{ termTypes: new Map([ ...cVars ].map(name => [ name, vRanges.rangeOf(name) ])), groups }];
    }
  }
}

/**
 * Get what the branches of a filter or BIND bind, which extends what those of its input bind.
 * @param c The context, with the bindings of each branch read so far.
 * @param operation The filter or BIND.
 * @param extendGroups Adds what the operation says to the groups of a branch, given the term types of the variables
 *   that the branch certainly binds.
 * @return The bindings of each branch that has solutions.
 */
function extendBranches(
  c: BranchBindingsContext,
  operation: Algebra.Filter | Algebra.Extend,
  extendGroups: (groups: BindingClusterSet, termTypes: ReadonlyMap<string, RangeSet>) => void,
): JoinPartner {
  const { cVars, vRanges } = cpMetaOf(c, operation);
  return getBranchBindings(c, operation.input).flatMap((branch) => {
    const termTypes = new Map(branch.termTypes);
    for (const name of cVars) {
      const range = vRanges.rangeOf(name);
      termTypes.set(name, termTypes.get(name)?.meet(range) ?? range);
    }
    const groups = branch.groups.clone();
    extendGroups(groups, termTypes);
    return groups.isContradictory ? [] : [{ termTypes, groups }];
  });
}

/**
 * Equate in the groups of a branch what the condition of a filter does: the variables of its assertions with their
 * terms, and the operands of its other `sameTerm` conjuncts.
 * @param c The context, with what each filter carries.
 * @param filter The filter.
 * @param groups The groups of the branch to extend.
 * @param termTypes The variables that the branch certainly binds.
 */
function equateByCondition(
  c: BranchBindingsContext,
  filter: Algebra.Filter,
  groups: BindingClusterSet,
  termTypes: ReadonlyMap<string, RangeSet>,
): void {
  const carried = assertionsCarriedBy(c, filter);
  const residual = carried ? carried.residual : filter.expression;
  const equations = [
    ...[ ...carried?.assertions.rebuildingSubstitution() ?? [] ]
      .map(([ name, term ]) => [ DF.variable(name), term ].map(side => c.AF.createTermExpression(side))),
    ...(residual ? splitConjunction(residual) : []).flatMap(conjunct =>
      conjunct.subType === Algebra.ExpressionTypes.OPERATOR && conjunct.operator === 'sameterm' ?
          [ conjunct.args ] :
          []),
  ];
  for (const [ left, right ] of equations) {
    if ([ left, right ].every(side => isFunctionOfVariables(c, side, termTypes) &&
      ![ ...collectVariableNames(c.astTransformer, side) ].some(name => isOuterVariable(c, name)))) {
      groups.equate(left, right);
    }
  }
}

/**
 * Check if an expression has the same value wherever some variables, which are certainly bound, have the same values.
 * @param c The context, with the transformer.
 * @param expression The expression.
 * @param termTypes The variables.
 * @return If it is stable and reads no other variables.
 */
function isFunctionOfVariables(
  c: BranchBindingsContext,
  expression: Algebra.Expression,
  termTypes: ReadonlyMap<string, RangeSet>,
): boolean {
  return isStableExpression(c, expression) &&
    [ ...collectVariableNames(c.astTransformer, expression) ].every(name => termTypes.has(name));
}

/**
 * Check if a variable is one of the solution of the EXISTS that a branch is in, which keeps its value whatever a BIND
 * in the pattern says.
 * @param c The context, with the solution of the EXISTS.
 * @param name The name of the variable.
 * @return If that solution may bind it.
 */
function isOuterVariable(c: BranchBindingsContext, name: string): boolean {
  return outerBinding(c.existenceScope, name) !== 'none';
}

/**
 * Read what an operation without branches of its own binds its variables to: a VALUES one of the terms of its rows, a
 * join what one of its operands binds them to, preferring one term, and a SOURCE what the facts on it declare.
 * @param c The context, with the bindings of each branch read so far.
 * @param operation The operation.
 * @return Gives what it binds a variable to that its every solution binds, or undefined if nothing is known.
 */
function readKnownBindingsOfLeaf(
  c: BranchBindingsContext,
  operation: Algebra.Operation,
): (name: string) => KnownBinding | undefined {
  if (operation.type === Algebra.Types.VALUES) {
    return name => unionKnownBindings(operation.bindings.map(row => getKnownBindingOfTerm(row[name])));
  }
  if (operation.type === Algebra.Types.JOIN) {
    const partners = toJoinPartners(c, operation);
    return (name) => {
      const knownBindings = partners.map(branches => getKnownBindingOfBranches(branches, name))
        .filter(knownBinding => knownBinding !== undefined);
      return knownBindings.find(knownBinding => getTermOfKnownBinding(knownBinding)) ?? knownBindings[0];
    };
  }
  const knownBindings = getKnownBindings(operation);
  return name => knownBindings.get(name);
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
  return branches.map(({ termTypes, groups }) => ({
    termTypes: new Map([ ...termTypes ].filter(([ name ]) => names.has(name))),
    groups: groups.restrictedTo(names),
  }));
}
