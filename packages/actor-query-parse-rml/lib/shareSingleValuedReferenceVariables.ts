import type { Algebra } from '@comunica/utils-algebra';
import { mapMappingSources, operationTransformer, renameVariables } from '@comunica/utils-mapping';
import type { ReferenceDescriber } from './ReferenceDescriber';

/**
 * Give the variables of a SOURCE operation that read the same single-valued reference one variable.
 *
 * `SOURCE(?a ← city, ?b ← city)` binds ?a and ?b to every pair of values of `city` in a record.
 * A record has at most one value for a single-valued reference, so that pair is the same value twice:
 * `SOURCE(?a ← city)`, with ?b renamed to ?a, has the same solutions.
 *
 * @param operation A lowered operation, in which each variable of a SOURCE operation is bound by that operation only.
 * @param describeReference Gives what the reference formulation of a SOURCE operation declares about a reference.
 * @return The operation, with the variables of each single-valued reference renamed to its first one.
 */
export function shareSingleValuedReferenceVariables<T extends Algebra.Operation>(
  operation: T,
  describeReference: ReferenceDescriber,
): T {
  const renames = new Map<string, string>();
  const withSharedVariables = mapMappingSources(operation, (mappingSource) => {
    const firstVariables = new Map<string, string>();
    const references = mappingSource.references.filter(({ variable, reference }) => {
      if (!describeReference(mappingSource, reference).isSingleValued) {
        return true;
      }
      const firstVariable = firstVariables.get(reference);
      if (firstVariable === undefined) {
        firstVariables.set(reference, variable.value);
        return true;
      }
      renames.set(variable.value, firstVariable);
      return false;
    });
    return { ...mappingSource, references };
  });
  return renames.size === 0 ?
    operation :
    renameVariables({ astTransformer: operationTransformer }, withSharedVariables, renames);
}
