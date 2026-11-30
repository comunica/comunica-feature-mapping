import { AlgebraFactory } from '@comunica/utils-algebra';
import type { RmlLogicalSource, RmlLogicalSourceReference } from './Algebra';
import { TypesRml } from './TypesRml';

/**
 * The algebra factory of Comunica, with the operation of the RML algebra that the SPARQL algebra does not have.
 */
export class RmlAlgebraFactory extends AlgebraFactory {
  /**
   * Create the source operator of the RML algebra.
   * @param sourceUrl The URL or path of the data source.
   * @param referenceFormulation The IRI of the language the iterator and references are written in.
   * @param references The references to evaluate on each record, and the variables to bind their values to.
   * @param iterator The expression selecting the records of the source, if the reference formulation needs one.
   * @return The RML logical source operation.
   */
  public createRmlLogicalSource(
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
}
