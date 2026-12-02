import type { ComunicaDataFactory } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { algebraUtils } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';

/**
 * Create a factory of variables that occur nowhere in an operation, also not out of scope.
 * @param operation The operation that the variables are added to.
 * @param dataFactory The factory to create variables with.
 * @return A function that creates another variable on each call.
 */
export function createUnusedVariableFactory(
  operation: Algebra.Operation,
  dataFactory: ComunicaDataFactory,
): () => RDF.Variable {
  const usedVariableNames = new Set<string>();
  algebraUtils.transformer.visitObject(operation, (value: Partial<RDF.Term>) => {
    if (value.termType === 'Variable') {
      usedVariableNames.add(value.value!);
    }
  });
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
    (copy: Partial<RDF.Term>) => copy.termType === 'Variable' ? mapVariable(<RDF.Variable> copy) : copy,
    // Terms are kept as they are, except for quad patterns and triple terms, which can hold variables
    (original: Partial<RDF.Term>) => original.termType === undefined || original.termType === 'Quad' ?
        {} :
        { continue: false, copy: false },
  );
}
