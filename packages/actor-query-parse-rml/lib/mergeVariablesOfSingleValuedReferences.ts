import type { Algebra } from '@comunica/utils-algebra';
import { mapMappingSources, operationTransformer, renameVariables } from '@comunica/utils-mapping';
import type { ReferenceFactsGetter } from './ReferenceFactsGetter';

/**
 * Merge the variables that a SOURCE operation binds to the same single-valued reference, which a record gives at most
 * one value: `SOURCE(?a ← city, ?b ← city)` has the solutions of `SOURCE(?a ← city)` with ?b renamed to ?a.
 * @param operation A lowered operation, in which each variable of a SOURCE operation is bound by that operation only.
 * @param getReferenceFacts Gives what the reference formulation of a SOURCE operation declares about a reference.
 * @return The operation, with the variables of each single-valued reference renamed to their representative, the
 *   first one.
 */
export function mergeVariablesOfSingleValuedReferences<T extends Algebra.Operation>(
  operation: T,
  getReferenceFacts: ReferenceFactsGetter,
): T {
  const renames = new Map<string, string>();
  const withMergedVariables = mapMappingSources(operation, (mappingSource) => {
    const representativeNames = new Map<string, string>();
    const references = mappingSource.references.filter(({ variable, reference }) => {
      if (!getReferenceFacts(mappingSource, reference).isSingleValued) {
        return true;
      }
      const representativeName = representativeNames.get(reference);
      if (representativeName === undefined) {
        representativeNames.set(reference, variable.value);
        return true;
      }
      renames.set(variable.value, representativeName);
      return false;
    });
    return { ...mappingSource, references };
  });
  return renames.size === 0 ?
    operation :
    renameVariables({ astTransformer: operationTransformer }, withMergedVariables, renames);
}
