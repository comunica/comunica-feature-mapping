import { Algebra, algebraUtils, isKnownOperation, isKnownSubType } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';
import { hasVariables } from './BodyValue';

/**
 * Get the constants that the body of a view definition binds variables to: for each such variable, the one term that
 * every solution binds it to, if it binds it at all.
 *
 * A lowered mapping binds the constant of a term map with a BIND, so a head variable often stands for a constant,
 * such as the predicate or class of a triples map. This is a naive walk over the operations that a lowered mapping
 * builds: filters, projections, joins and BINDs. It stops at any other operation.
 * It need not be complete: a view definition whose constant it misses is still unfolded,
 * and only the optimizations after the unfolding find that it matches nothing.
 * @param operation The body of a view definition.
 * @return The constant of each variable that the walk finds the body only binds to that constant.
 */
export function getBodyConstants(operation: Algebra.Operation): Map<string, RDF.Term> {
  if (isKnownOperation(operation, Algebra.Types.FILTER)) {
    // A filter only drops solutions
    return getBodyConstants(operation.input);
  }
  if (isKnownOperation(operation, Algebra.Types.PROJECT)) {
    const projected = new Set(operation.variables.map(variable => variable.value));
    return new Map([ ...getBodyConstants(operation.input) ].filter(([ name ]) => projected.has(name)));
  }
  if (isKnownOperation(operation, Algebra.Types.EXTEND)) {
    // The variable of a BIND is not in scope of its input, so its input can not bind it to another term
    const constants = getBodyConstants(operation.input);
    const { expression } = operation;
    if (isKnownSubType(expression, Algebra.ExpressionTypes.TERM) && isGround(expression.term)) {
      constants.set(operation.variable.value, expression.term);
    }
    return constants;
  }
  if (isKnownOperation(operation, Algebra.Types.JOIN)) {
    return getJoinConstants(operation.input);
  }
  return new Map();
}

/**
 * Get the constants of a join: those of an operand that every other operand either binds to the same constant,
 * or does not mention at all, as a solution of the join takes the binding of each variable from its operands.
 * Operands that bind a variable to different constants never join, but that is left to the unification.
 * @param operands The operands of the join.
 * @return The constant of each variable that the join only binds to that constant.
 */
function getJoinConstants(operands: Algebra.Operation[]): Map<string, RDF.Term> {
  const constantsPerOperand = operands.map(getBodyConstants);
  const variablesPerOperand = operands.map(operand => algebraUtils.getVariableNames(operand));
  const constants = new Map<string, RDF.Term>();
  for (const operandConstants of constantsPerOperand) {
    for (const [ name, term ] of operandConstants) {
      const isConstantInEveryOperand = constantsPerOperand.every((otherConstants, index) =>
        otherConstants.get(name)?.equals(term) ?? !variablesPerOperand[index].has(name));
      if (isConstantInEveryOperand) {
        constants.set(name, term);
      }
    }
  }
  return constants;
}

/**
 * Check if a term is the same in every solution: no variable, and no triple term with a variable.
 * @param term A term.
 * @return If it is ground.
 */
export function isGround(term: RDF.Term): boolean {
  return term.termType !== 'Variable' && !(term.termType === 'Quad' && hasVariables(term));
}
