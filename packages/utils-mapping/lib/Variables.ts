import type { Algebra } from '@comunica/utils-algebra';
import { algebraUtils } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';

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
