import type { Algebra } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';
import type { TypesMapping } from './TypesMapping';

/**
 * A reference of a mapping source, and the variable its values are bound to.
 */
export interface MappingSourceReference {
  /**
   * The variable that the values of the reference are bound to.
   */
  variable: RDF.Variable;
  /**
   * An expression in the reference formulation of the logical source, which selects values within a record.
   * @example `name` for a CSV column, or `$.address.city` for JSONPath.
   */
  reference: string;
}

/**
 * A non-standard operator to represent the source operator of the RML algebra.
 * It returns one solution per combination of referenced values, for each record the iterator selects
 * in the logical source that the operation is assigned to, see {@link MappingAlgebraFactory.createMappingSource}.
 * https://arxiv.org/abs/2503.10385
 */
export interface MappingSourceUnopened extends Algebra.BaseOperation {
  type: TypesMapping.MAPPING_SOURCE;
  /**
   * An expression in the reference formulation that selects the records in the data.
   * Reference formulations with a fixed notion of records, such as the rows of CSV, need none.
   * @example `$.people[*]` for JSONPath.
   */
  iterator?: string;
  /**
   * The references to evaluate on each record, with the variables that this operation binds their values to.
   */
  references: MappingSourceReference[];
}
export type MappingSource = Algebra.Opened<MappingSourceUnopened>;
