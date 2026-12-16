import { Algebra, algebraUtils, isKnownOperation, isKnownSubType } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';
import { termIsStaticTerm } from './cpVars/typeGuards';
import type { Word } from './WordEquations';
import { getIriWords } from './WordEquations';

/**
 * Check if a copied object is a VALUES operation.
 * @param value An object within an operation.
 * @return If it has the type of VALUES operations.
 */
function isValues(value: object): value is Algebra.Values {
  return 'type' in value && value.type === Algebra.Types.VALUES;
}

/**
 * Copy an operation with its variables replaced.
 * @param operation The operation, of any type.
 * @param mapVariable Gives the variable to replace a variable by.
 * @return The copy, which keeps the source that an operation is assigned to.
 */
export function mapOperationVariables<O extends Algebra.Operation>(
  operation: O,
  mapVariable: (variable: RDF.Variable) => RDF.Variable,
): O {
  return <O> algebraUtils.transformer.transformObject(
    operation,
    (copy: object, original: object) => {
      if ('termType' in copy && copy.termType === 'Variable') {
        return mapVariable(<RDF.Variable> copy);
      }
      // The rows of a VALUES are keyed by the names of its variables, which are already renamed
      if (isValues(copy) && isValues(original)) {
        return {
          ...copy,
          bindings: copy.bindings.map(binding => Object.fromEntries(original.variables
            .flatMap((variable, index) => variable.value in binding ?
                [[ copy.variables[index].value, binding[variable.value] ]] :
                []))),
        };
      }
      return copy;
    },
    // Terms are kept as they are, except for quad patterns and triple terms, which can hold variables
    (original: Partial<RDF.Term>) => original.termType === undefined || original.termType === 'Quad' ?
        {} :
        { continue: false, copy: false },
  );
}

/**
 * Get the constants that an operation binds variables to: for each such variable, the one term that every solution
 * binds it to, if it binds it at all.
 * @param operation An operation.
 * @return The constant of each variable that the walk of {@link getBoundValues} finds the operation only binds to that
 *   constant.
 */
export function getConstantBindings(operation: Algebra.Operation): Map<string, RDF.Term> {
  const constants = new Map<string, RDF.Term>();
  const boundConstants = getBoundValues(operation, expression =>
    isKnownSubType(expression, Algebra.ExpressionTypes.TERM) && termIsStaticTerm(expression.term) ?
      expression.term :
      undefined);
  for (const [ name, [ constant, ...others ]] of boundConstants) {
    if (others.every(other => other.equals(constant))) {
      constants.set(name, constant);
    }
  }
  return constants;
}

/**
 * Get the words of the IRIs that an operation binds variables to: for each such variable,
 * words of which every term that a solution binds it to is one, if it binds it at all.
 * @param operation An operation.
 * @return The words of each variable that the walk of {@link getBoundValues} finds the operation only binds to IRIs
 *   of those words.
 */
export function getIriWordBindings(operation: Algebra.Operation): Map<string, Word[]> {
  return new Map([ ...getBoundValues(operation, getIriWords) ].map(([ name, words ]) => [ name, words.flat() ]));
}

/**
 * Get what an operation binds variables to, as read from the expressions of the BINDs that give them their values.
 *
 * This is a naive walk over filters, projections, joins and BINDs, the operations with which a lowered mapping binds
 * the terms of its term maps. It stops at any other operation, so it need not find every variable.
 * @param operation An operation.
 * @param read Reads a value from the expression of a BIND, or undefined if it reads nothing.
 * @return For each variable that every solution leaves unbound or binds with a BIND that `read` reads,
 *   the values of those BINDs: one, or one per operand of a join that binds it.
 */
function getBoundValues<T>(
  operation: Algebra.Operation,
  read: (expression: Algebra.Expression) => T | undefined,
): Map<string, T[]> {
  if (isKnownOperation(operation, Algebra.Types.FILTER)) {
    // A filter only drops solutions
    return getBoundValues(operation.input, read);
  }
  if (isKnownOperation(operation, Algebra.Types.PROJECT)) {
    const projected = new Set(operation.variables.map(variable => variable.value));
    return new Map([ ...getBoundValues(operation.input, read) ].filter(([ name ]) => projected.has(name)));
  }
  if (isKnownOperation(operation, Algebra.Types.EXTEND)) {
    // The variable of a BIND is not in scope of its input, so its input can not bind it otherwise
    const values = getBoundValues(operation.input, read);
    const value = read(operation.expression);
    if (value !== undefined) {
      values.set(operation.variable.value, [ value ]);
    }
    return values;
  }
  if (isKnownOperation(operation, Algebra.Types.JOIN)) {
    return getJoinBoundValues(operation.input, read);
  }
  return new Map();
}

/**
 * Get what a join binds variables to: a solution of the join takes the binding of each variable from an operand
 * that binds it, so a variable is only kept if every operand that mentions it binds it with a BIND that is read.
 * @param operands The operands of the join.
 * @param read Reads a value from the expression of a BIND.
 * @return For each variable that is kept, the values of all operands.
 */
function getJoinBoundValues<T>(
  operands: Algebra.Operation[],
  read: (expression: Algebra.Expression) => T | undefined,
): Map<string, T[]> {
  const valuesPerOperand = operands.map(operand => getBoundValues(operand, read));
  const variablesPerOperand = operands.map(operand => algebraUtils.getVariableNames(operand));
  const values = new Map<string, T[]>();
  for (const name of new Set(valuesPerOperand.flatMap(operandValues => [ ...operandValues.keys() ]))) {
    const isReadInEveryOperand = valuesPerOperand.every((operandValues, index) =>
      operandValues.has(name) || !variablesPerOperand[index].has(name));
    if (isReadInEveryOperand) {
      values.set(name, valuesPerOperand.flatMap(operandValues => operandValues.get(name) ?? []));
    }
  }
  return values;
}
