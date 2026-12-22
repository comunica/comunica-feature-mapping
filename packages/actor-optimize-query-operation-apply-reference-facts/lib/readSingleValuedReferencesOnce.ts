import type { Algebra, AlgebraFactory } from '@comunica/utils-algebra';
import type { MappingSource } from '@comunica/utils-mapping';
import { getReferenceFacts } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';

/**
 * Let a SOURCE operation read a single-valued reference once, and bind its other variables of that reference to
 * copies, as a record gives the reference at most one value: `SOURCE(?a ← city, ?b ← city)` is
 * `SOURCE(?a ← city) BIND(?a AS ?b)`.
 * @param mappingSource The SOURCE operation, which carries the facts of its references.
 * @param algebraFactory The factory to create the BINDs with.
 * @return The operation, in which each variable of a single-valued reference but its representative, the first one,
 *   is a copy.
 */
export function readSingleValuedReferencesOnce(
  mappingSource: MappingSource,
  algebraFactory: AlgebraFactory,
): Algebra.Operation {
  const representatives = new Map<string, RDF.Variable>();
  const copies: { variable: RDF.Variable; representative: RDF.Variable }[] = [];
  const references = mappingSource.references.filter(({ variable, reference }) => {
    const representative = representatives.get(reference);
    // The representative can be in another group, which a record can bind without this one
    if (representative && !mappingSource.referenceGroups &&
      getReferenceFacts(mappingSource, reference).isSingleValued) {
      copies.push({ variable, representative });
      return false;
    }
    representatives.set(reference, representative ?? variable);
    return true;
  });
  const readOnce: MappingSource = { ...mappingSource, references };
  return copies.reduce<Algebra.Operation>(
    (input, { variable, representative }) =>
      algebraFactory.createExtend(input, variable, algebraFactory.createTermExpression(representative)),
    readOnce,
  );
}
