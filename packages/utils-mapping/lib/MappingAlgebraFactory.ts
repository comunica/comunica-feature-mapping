import { AlgebraFactory } from '@comunica/utils-algebra';
import type { MappingSource, MappingSourceReference } from './Algebra';
import { TypesMapping } from './TypesMapping';

/**
 * The algebra factory of Comunica, with the source operation of mappings, which the SPARQL algebra does not have.
 */
export class MappingAlgebraFactory extends AlgebraFactory {
  /**
   * Create the source operator of the RML algebra.
   * @param sourceUrl The URL or path of the data source.
   * @param referenceFormulation The IRI of the language the iterator and references are written in.
   * @param references The references to evaluate on each record, and the variables to bind their values to.
   * @param iterator The expression selecting the records of the source, if the reference formulation needs one.
   * @return The mapping source operation.
   */
  public createMappingSource(
    sourceUrl: string,
    referenceFormulation: string,
    references: MappingSourceReference[],
    iterator?: string,
  ): MappingSource {
    return {
      type: TypesMapping.MAPPING_SOURCE,
      sourceUrl,
      referenceFormulation,
      iterator,
      references,
    };
  }
}
