import { Algebra, algebraUtils, isKnownOperation, isKnownSubType } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';
import { termIsStaticTerm } from './cpVars/typeGuards';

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
 *
 * This is a naive walk over filters, projections, joins and BINDs, the operations with which a lowered mapping binds
 * the constant of a term map. It stops at any other operation, so it need not find every constant.
 * @param operation An operation.
 * @return The constant of each variable that the walk finds the operation only binds to that constant.
 */
export function getConstantBindings(operation: Algebra.Operation): Map<string, RDF.Term> {
  if (isKnownOperation(operation, Algebra.Types.FILTER)) {
    // A filter only drops solutions
    return getConstantBindings(operation.input);
  }
  if (isKnownOperation(operation, Algebra.Types.PROJECT)) {
    const projected = new Set(operation.variables.map(variable => variable.value));
    return new Map([ ...getConstantBindings(operation.input) ].filter(([ name ]) => projected.has(name)));
  }
  if (isKnownOperation(operation, Algebra.Types.EXTEND)) {
    // The variable of a BIND is not in scope of its input, so its input can not bind it to another term
    const constants = getConstantBindings(operation.input);
    const { expression } = operation;
    if (isKnownSubType(expression, Algebra.ExpressionTypes.TERM) && termIsStaticTerm(expression.term)) {
      constants.set(operation.variable.value, expression.term);
    }
    return constants;
  }
  if (isKnownOperation(operation, Algebra.Types.JOIN)) {
    return getJoinConstantBindings(operation.input);
  }
  return new Map();
}

/**
 * Get the constants of a join: those of an operand that every other operand either binds to the same constant,
 * or does not mention at all, as a solution of the join takes the binding of each variable from its operands.
 * @param operands The operands of the join.
 * @return The constant of each variable that the join only binds to that constant.
 */
function getJoinConstantBindings(operands: Algebra.Operation[]): Map<string, RDF.Term> {
  const constantsPerOperand = operands.map(getConstantBindings);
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
