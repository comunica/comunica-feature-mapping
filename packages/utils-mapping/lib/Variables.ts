import type { ComunicaDataFactory } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';

/**
 * The key of the metadata of an operation, which holds no variables, but annotations such as the assigned source.
 */
const KEY_METADATA = 'metadata';

/**
 * Check if a value within an operation is an RDF term.
 * @param value The value.
 * @return If the value is a term.
 */
function isTerm(value: object): value is RDF.Term {
  return 'termType' in value;
}

/**
 * Collect the names of all variables within an operation, also those that are not in scope.
 * @param value An operation, or a value within one.
 * @param variableNames The set to add the names to.
 */
function collectVariableNames(value: unknown, variableNames: Set<string>): void {
  if (typeof value !== 'object' || value === null) {
    return;
  }
  if (isTerm(value) && value.termType === 'Variable') {
    variableNames.add(value.value);
    return;
  }
  for (const [ key, entry ] of Object.entries(value)) {
    if (key !== KEY_METADATA) {
      collectVariableNames(entry, variableNames);
    }
  }
}

/**
 * Create a factory of variables that occur nowhere in an operation.
 * @param operation The operation that the variables are added to.
 * @param dataFactory The factory to create variables with.
 * @return A function that creates another variable on each call.
 */
export function createUnusedVariableFactory(
  operation: Algebra.Operation,
  dataFactory: ComunicaDataFactory,
): () => RDF.Variable {
  const usedVariableNames = new Set<string>();
  collectVariableNames(operation, usedVariableNames);
  let counter = 0;
  return () => {
    let variableName: string;
    do {
      variableName = `view${counter++}`;
    } while (usedVariableNames.has(variableName));
    return dataFactory.variable(variableName);
  };
}

/**
 * Copy an operation with its variables replaced.
 * @param value An operation, or a value within one.
 * @param mapVariable Gives the variable to replace a variable by.
 * @return The copy, which shares the metadata of the operations.
 */
export function mapOperationVariables<T>(value: T, mapVariable: (variable: RDF.Variable) => RDF.Variable): T {
  if (typeof value !== 'object' || value === null) {
    return value;
  }
  if (Array.isArray(value)) {
    return <T> value.map(entry => mapOperationVariables(entry, mapVariable));
  }
  if (isTerm(value) && value.termType !== 'Quad') {
    return value.termType === 'Variable' ? <T> mapVariable(value) : value;
  }
  // Quad patterns and triple terms are quads, which keep their methods
  const copy = Object.create(Object.getPrototypeOf(value));
  for (const [ key, entry ] of Object.entries(value)) {
    copy[key] = key === KEY_METADATA ? entry : mapOperationVariables(entry, mapVariable);
  }
  return copy;
}
