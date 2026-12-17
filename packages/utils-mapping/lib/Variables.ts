import { Algebra, algebraUtils, isKnownOperation } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';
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
 * Get the words of the IRIs that an operation binds variables to: for each such variable,
 * words of which every term that a solution binds it to is one, if it binds it at all.
 * A constant IRI has one word.
 *
 * This is a naive walk over filters, projections, joins and BINDs, the operations with which a lowered mapping binds
 * the terms of its term maps. It stops at any other operation, so it need not find every variable.
 * @param operation An operation.
 * @return The words of each variable that every solution leaves unbound or binds with a BIND of words.
 */
export function getIriWordBindings(operation: Algebra.Operation): Map<string, Word[]> {
  if (isKnownOperation(operation, Algebra.Types.FILTER)) {
    // A filter only drops solutions
    return getIriWordBindings(operation.input);
  }
  if (isKnownOperation(operation, Algebra.Types.PROJECT)) {
    const projected = new Set(operation.variables.map(variable => variable.value));
    return new Map([ ...getIriWordBindings(operation.input) ].filter(([ name ]) => projected.has(name)));
  }
  if (isKnownOperation(operation, Algebra.Types.EXTEND)) {
    // The variable of a BIND is not in scope of its input, so its input can not bind it otherwise
    const words = getIriWordBindings(operation.input);
    const boundWords = getIriWords(operation.expression);
    if (boundWords) {
      words.set(operation.variable.value, boundWords);
    }
    return words;
  }
  if (isKnownOperation(operation, Algebra.Types.JOIN)) {
    return getJoinIriWordBindings(operation.input);
  }
  return new Map();
}

/**
 * Get the words of the IRIs that a join binds variables to: a solution of the join takes the binding of each variable
 * from an operand that binds it, so a variable is only kept if every operand that mentions it binds it to such IRIs.
 * @param operands The operands of the join.
 * @return For each variable that is kept, the words of all operands.
 */
function getJoinIriWordBindings(operands: Algebra.Operation[]): Map<string, Word[]> {
  const wordsPerOperand = operands.map(operand => getIriWordBindings(operand));
  const variablesPerOperand = operands.map(operand => algebraUtils.getVariableNames(operand));
  const words = new Map<string, Word[]>();
  for (const name of new Set(wordsPerOperand.flatMap(operandWords => [ ...operandWords.keys() ]))) {
    const isBoundInEveryOperand = wordsPerOperand.every((operandWords, index) =>
      operandWords.has(name) || !variablesPerOperand[index].has(name));
    if (isBoundInEveryOperand) {
      words.set(name, wordsPerOperand.flatMap(operandWords => operandWords.get(name) ?? []));
    }
  }
  return words;
}
