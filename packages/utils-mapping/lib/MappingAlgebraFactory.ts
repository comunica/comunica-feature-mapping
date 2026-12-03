import type { IQuerySourceWrapper } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { assignOperationSource } from '@comunica/utils-query-operation';
import type { MappingSource, MappingSourceReference } from './Algebra';
import { TypesMapping } from './TypesMapping';

/**
 * The algebra factory of Comunica, with the source operation of mappings, which the SPARQL algebra does not have.
 */
export class MappingAlgebraFactory extends AlgebraFactory {
  /**
   * Create the source operator of the RML algebra.
   * @param logicalSource The logical source to read, which the operation is assigned to.
   * @param references The references to evaluate on each record, and the variables to bind their values to.
   * @param iterator The expression selecting the records of the source, if the reference formulation needs one.
   * @return The mapping source operation.
   */
  public createMappingSource(
    logicalSource: IQuerySourceWrapper,
    references: MappingSourceReference[],
    iterator?: string,
  ): MappingSource {
    return assignOperationSource({ type: TypesMapping.MAPPING_SOURCE, iterator, references }, logicalSource);
  }

  /**
   * Create a filter that only keeps the solutions for which all conditions hold.
   * @param input The operation to filter.
   * @param conditions The conditions to hold.
   * @return The filter on the conjunction of the conditions, or the input itself if there are none.
   */
  public createConjunctiveFilter(input: Algebra.Operation, conditions: Algebra.Expression[]): Algebra.Operation {
    if (conditions.length === 0) {
      return input;
    }
    return this.createFilter(input, conditions
      .reduce((left, right) => this.createOperatorExpression('&&', [ left, right ])));
  }
}
