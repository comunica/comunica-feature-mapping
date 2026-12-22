import type * as RDF from '@rdfjs/types';
import type { Algebra } from '@traqula/algebra-transformations-1-2';
import type { RmlAlgebra } from '../rmlAlgebra';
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
 * The SOURCE operation, the source operator of the RML algebra with a variable per attribute, see the
 * algebra-equivalence.md of this package.
 * It names its logical source, which whoever evaluates the operation reads.
 */
export interface MappingSource extends Algebra.BaseOperation, RmlAlgebra.LogicalSource {
  type: TypesMapping.MAPPING_SOURCE;
  /**
   * The references to evaluate on each record, with the variables that this operation binds their values to.
   */
  references: MappingSourceReference[];
  /**
   * Groups of further references, if any. A record binds each group whose references all have a value, which an empty
   * group always does, and gives no solution if it binds none.
   */
  referenceGroups?: MappingSourceReference[][];
  /**
   * The variable bound to the position of each record, an xsd:integer from 0, if any, which the order of records of the
   * reference formulation keeps the same in every read.
   */
  recordVariable?: RDF.Variable;
}
