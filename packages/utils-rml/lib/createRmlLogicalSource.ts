import type { RmlLogicalSource, RmlLogicalSourceReference } from './Algebra';
import { TypesRml } from './TypesRml';

// TODO: I think we should do this with a factory? To be consistent with comunica

/**
 * Create the source operator of the RML algebra.
 * @param sourceUrl The URL or path of the data source.
 * @param referenceFormulation The IRI of the language the iterator and references are written in.
 * @param references The references to evaluate on each record, and the variables to bind their values to.
 * @param iterator The expression selecting the records of the source, if the reference formulation needs one.
 * @return The RML logical source operation.
 */
export function createRmlLogicalSource(
  sourceUrl: string,
  referenceFormulation: string,
  references: RmlLogicalSourceReference[],
  iterator?: string,
): RmlLogicalSource {
  return {
    type: TypesRml.RML_LOGICAL_SOURCE,
    sourceUrl,
    referenceFormulation,
    iterator,
    references,
  };
}
