import { Algebra, algebraUtils } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';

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
