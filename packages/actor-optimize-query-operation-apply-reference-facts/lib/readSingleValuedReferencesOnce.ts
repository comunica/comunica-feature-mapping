import type { Algebra, AlgebraFactory } from '@comunica/utils-algebra';
import { mapMappingSources } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import type { ReferenceFactsGetter } from './ReferenceFactsGetter';

/**
 * Let each SOURCE operation read a single-valued reference once, and bind its other variables of that reference to
 * copies, as a record gives the reference at most one value: `SOURCE(?a ← city, ?b ← city)` is
 * `SOURCE(?a ← city) BIND(?a AS ?b)`.
 * @param operation An operation.
 * @param getReferenceFacts Gives what the reference formulation of a SOURCE operation declares about a reference.
 * @param algebraFactory The factory to create the BINDs with.
 * @return The operation, in which each variable of a single-valued reference but its representative, the first one,
 *   is a copy.
 */
export function readSingleValuedReferencesOnce<T extends Algebra.Operation>(
  operation: T,
  getReferenceFacts: ReferenceFactsGetter,
  algebraFactory: AlgebraFactory,
): T {
  return mapMappingSources(operation, (mappingSource) => {
    const representatives = new Map<string, RDF.Variable>();
    const copies: { variable: RDF.Variable; representative: RDF.Variable }[] = [];
    const references = mappingSource.references.filter(({ variable, reference }) => {
      const representative = representatives.get(reference);
      if (representative && getReferenceFacts(mappingSource, reference).isSingleValued) {
        copies.push({ variable, representative });
        return false;
      }
      representatives.set(reference, representative ?? variable);
      return true;
    });
    return copies.reduce<Algebra.Operation>(
      (input, { variable, representative }) =>
        algebraFactory.createExtend(input, variable, algebraFactory.createTermExpression(representative)),
      copies.length === 0 ? mappingSource : { ...mappingSource, references },
    );
  });
}
