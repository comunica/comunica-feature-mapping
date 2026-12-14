import type * as RDF from '@rdfjs/types';
import type { Algebra } from '@traqula/algebra-transformations-1-2';
import { AlgebraFactory } from '@traqula/algebra-transformations-1-2';
import type { RmlAlgebra } from '../rmlAlgebra';
import type { MappingSource, MappingSourceReference } from './MappingAlgebra';
import { TypesMapping } from './TypesMapping';

/**
 * The factory of the SPARQL algebra, with the source operation of mappings, which the SPARQL algebra does not have.
 */
export class MappingAlgebraFactory extends AlgebraFactory {
  /**
   * Create the SOURCE operation of a logical source.
   * @param logicalSource The source, reference formulation and iterator of the logical source.
   * @param references The references to evaluate on each record, with the variables to bind their values to.
   * @param recordVariable The variable to bind the position of each record to, if any.
   * @return The operation.
   */
  public createMappingSource(
    logicalSource: RmlAlgebra.LogicalSource,
    references: MappingSourceReference[],
    recordVariable?: RDF.Variable,
  ): MappingSource {
    const { sourceType, sourceUrl, referenceFormulation, iterator } = logicalSource;
    return {
      type: TypesMapping.MAPPING_SOURCE,
      sourceType,
      sourceUrl,
      referenceFormulation,
      iterator,
      references,
      ...recordVariable && { recordVariable },
    };
  }
}

/**
 * Create a filter that only keeps the solutions for which all conditions hold.
 * @param algebraFactory The factory to create the filter with.
 * @param input The operation to filter.
 * @param conditions The conditions to hold.
 * @return The filter on the conjunction of the conditions, or the input itself if there are none.
 */
export function createConjunctiveFilter(
  algebraFactory: AlgebraFactory,
  input: Algebra.BaseOperation,
  conditions: Algebra.BaseExpression[],
): Algebra.BaseOperation {
  if (conditions.length === 0) {
    return input;
  }
  return algebraFactory.createFilter(
    input,
    conditions.reduce((left, right) => algebraFactory.createOperatorExpression('&&', [ left, right ])),
  );
}
