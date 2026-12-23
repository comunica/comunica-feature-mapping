import type { AssertionFilterContext, KnownBinding, VRanges } from '@comunica/utils-mapping';
import {
  assertionsCarriedBy,
  BindingClusterSet,
  collectVariableNames,
  cpMetaOf,
  DF,
  getKnownBindingOfTerm,
  getKnownBindings,
  getTermOfKnownBinding,
  isOuterVariable,
  isStableExpression,
  isSubsetOf,
  sameTermOperands,
  splitConjunction,
  unionKnownBindings,
  unionSets,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';

/**
 * @fileoverview What the branches of an operation certainly bind its variables to, which decides what it joins with,
 * and the terms it shares with the operations it is joined with.
 */

/**
 * The bindings of each branch of an operation that is joined with, as each of its solutions comes from one branch: the
 * set of a branch holds the variables that its every solution binds.
 */
export type JoinPartner = BindingClusterSet[];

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
    (branches[0]?.names() ?? []).flatMap((name): [ string, RDF.Term ][] => {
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
  return unionKnownBindings(branches.map(branch => branch.knownBindingOf(name)));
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
      if (assertionsCarriedBy(c, operation)?.contradictory) {
        return [];
      }
      const equations = readEquations(c, operation);
      return extendBranches(c, operation, equations.length > 0, (bindings) => {
        const boundNames = new Set(bindings.names());
        for (const { operands: [ left, right ], names } of equations) {
          if (isSubsetOf(names, boundNames)) {
            bindings.equate(left, right);
          }
        }
      });
    }
    case Algebra.Types.EXTEND: {
      const { variable, expression } = operation;
      // It certainly binds its variable where its expression is a stable one of variables that are certainly bound.
      // Otherwise, an operation above may still bind the variable where it is unbound here.
      const isEquation = cpMetaOf(c, operation).cVars.has(variable.value) &&
        !isOuterVariable(c.existenceScope, variable.value);
      return extendBranches(c, operation, isEquation, bindings => bindings.bind(variable, expression));
    }
    default: {
      const extended = getExtendedInput(operation);
      return extended ?
        restrictToVariables(getBranchBindings(c, extended.input), extended.projected) :
        withSolutionsOnly([ readBindingsOfLeaf(c, operation) ]);
    }
  }
}

/**
 * Get what the branches of a filter or BIND bind, which extends what those of its input bind.
 * @param c The context, with the bindings of each branch read so far.
 * @param operation The filter or BIND.
 * @param isEquation If the operation equates values, besides binding variables in every solution.
 * @param equate Adds those equations to the bindings of a branch of its input.
 * @return The bindings of each branch that has solutions.
 */
function extendBranches(
  c: BranchBindingsContext,
  operation: Algebra.Filter | Algebra.Extend,
  isEquation: boolean,
  equate: (bindings: BindingClusterSet) => void,
): JoinPartner {
  const branches = getBranchBindings(c, operation.input);
  // The branches of the input hold the variables that it certainly binds, with their term types
  const { cVars, vRanges } = cpMetaOf(c, operation);
  const inputMeta = cpMetaOf(c, operation.input);
  const narrowedNames = [ ...cVars ].filter(name =>
    !inputMeta.cVars.has(name) || inputMeta.vRanges.rangeOf(name) !== vRanges.rangeOf(name));
  if (narrowedNames.length === 0 && !isEquation) {
    return branches;
  }
  return withSolutionsOnly(branches.map((branch) => {
    const bindings = branch.clone();
    assertTermTypeRanges(bindings, narrowedNames, vRanges);
    if (isEquation) {
      equate(bindings);
    }
    return bindings;
  }));
}

/**
 * Add variables that every solution of an operation binds to the bindings of a branch, with their term types.
 * @param bindings The bindings of the branch to extend.
 * @param names The names of the variables.
 * @param vRanges The term types of the variables of the operation.
 */
function assertTermTypeRanges(bindings: BindingClusterSet, names: Iterable<string>, vRanges: VRanges): void {
  for (const name of names) {
    bindings.assertTermTypeRange(name, vRanges.rangeOf(name));
  }
}

/**
 * Drop the branches without solutions.
 * @param branches The bindings of branches.
 * @return Those that are not contradictory.
 */
function withSolutionsOnly(branches: JoinPartner): JoinPartner {
  return branches.filter(bindings => !bindings.isContradictory);
}

/**
 * An equation of a condition: its operands have the same value wherever it holds.
 */
interface Equation {
  operands: [ Algebra.Expression, Algebra.Expression ];
  /** The variables that the operands read. */
  names: Set<string>;
}

/**
 * Read what the condition of a filter equates: the variables of its assertions with their terms, and the operands of
 * its other `sameTerm` conjuncts.
 * @param c The context, with what each filter carries.
 * @param filter The filter.
 * @return The equations of stable expressions, none of which reads a variable of the solution of an EXISTS around it.
 */
function readEquations(c: BranchBindingsContext, filter: Algebra.Filter): Equation[] {
  const carried = assertionsCarriedBy(c, filter);
  const assertedOperands = [ ...carried?.assertions.rebuildingSubstitution() ?? [] ]
    .map(([ name, term ]): Equation['operands'] =>
      [ c.AF.createTermExpression(DF.variable(name)), c.AF.createTermExpression(term) ]);
  const residual = carried ? carried.residual : filter.expression;
  const residualOperands = (residual ? splitConjunction(residual) : [])
    .map(conjunct => sameTermOperands(conjunct))
    .filter(operands => operands !== undefined);
  return [ ...assertedOperands, ...residualOperands ]
    .filter(operands => operands.every(operand => isStableExpression(c, operand)))
    .map(operands => ({
      operands,
      names: unionSets(operands.map(operand => collectVariableNames(c.astTransformer, operand))),
    }))
    .filter(({ names }) => ![ ...names ].some(name => isOuterVariable(c.existenceScope, name)));
}

/**
 * Read the bindings of an operation without branches of its own: a VALUES binds a variable to one of the terms of its
 * rows, a join to what each of its operands binds it to, and a SOURCE to what the facts on it declare.
 * @param c The context, with the bindings of each branch read so far.
 * @param operation The operation.
 * @return Its bindings.
 */
function readBindingsOfLeaf(c: BranchBindingsContext, operation: Algebra.Operation): BindingClusterSet {
  const bindings = new BindingClusterSet(c);
  const { cVars, vRanges } = cpMetaOf(c, operation);
  assertTermTypeRanges(bindings, cVars, vRanges);
  const names = bindings.names().filter(name => !isOuterVariable(c.existenceScope, name));
  for (const knownBindingOf of readKnownBindingsOfLeaf(c, operation)) {
    for (const name of names) {
      bindings.assertKnownBinding(name, knownBindingOf(name));
    }
  }
  return bindings;
}

/**
 * Read what an operation without branches of its own is known to bind its variables to.
 * @param c The context, with the bindings of each branch read so far.
 * @param operation The operation.
 * @return Functions that each give something it is known to bind a variable to, or undefined if nothing is known: one
 *   per join partner that a join gives, and one for another operation.
 */
function readKnownBindingsOfLeaf(
  c: BranchBindingsContext,
  operation: Algebra.Operation,
): ((name: string) => KnownBinding | undefined)[] {
  if (operation.type === Algebra.Types.VALUES) {
    return [ name => unionKnownBindings(operation.bindings.map(row => getKnownBindingOfTerm(row[name]))) ];
  }
  if (operation.type === Algebra.Types.JOIN) {
    return toJoinPartners(c, operation).map(branches => name => getKnownBindingOfBranches(branches, name));
  }
  const knownBindings = getKnownBindings(operation, c);
  return [ name => knownBindings.get(name) ];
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
  return branches.map(bindings => bindings.restrictedTo(names));
}
