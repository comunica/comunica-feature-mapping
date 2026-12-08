import type { IActionContext } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { algebraUtils } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';
import type { RmlAlgebra } from './rml/rmlAlgebra';
import { TypesMapping } from './TypesMapping';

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
 * The data of a logical source, and the iterator that selects its records: the logical source of the RML algebra.
 */
export type MappingLogicalSource = RmlAlgebra.LogicalSource;

/**
 * The SOURCE operation, the source operator of the RML algebra with a variable per attribute, see the
 * algebra-equivalence.md of this package.
 * It names its logical source, and the query source identified for that logical source evaluates it.
 */
export interface MappingSourceUnopened extends Algebra.BaseOperation, MappingLogicalSource {
  type: TypesMapping.MAPPING_SOURCE;
  /**
   * The references to evaluate on each record, with the variables that this operation binds their values to.
   */
  references: MappingSourceReference[];
  /**
   * The variable bound to the position of each record, an xsd:integer from 0, if any, which the order of records of the
   * reference formulation keeps the same in every read.
   */
  recordVariable?: RDF.Variable;
  metadata?: Record<string, unknown> & {
    /**
     * The context to read the logical source with, if it needs one of its own, such as that of the mapping that names
     * it. It is in the metadata, which a transformation of the operation keeps as it is, like its query source.
     */
    sourceContext?: IActionContext;
  };
}
export type MappingSource = Algebra.Opened<MappingSourceUnopened>;

/**
 * Check if an object within an operation is a SOURCE operation.
 * @param object An object within an operation.
 * @return If it has the type of SOURCE operations.
 */
export function isMappingSource(object: object): object is MappingSource {
  return 'type' in object && object.type === TypesMapping.MAPPING_SOURCE;
}

/**
 * Replace the SOURCE operations within an operation.
 * @param operation An operation.
 * @param transform Gives the operation to replace a SOURCE operation with.
 * @return A copy of the operation with the replaced SOURCE operations.
 */
export function mapMappingSources<T extends Algebra.Operation>(
  operation: T,
  transform: (mappingSource: MappingSource) => Algebra.Operation,
): T {
  return <T> algebraUtils.transformer.transformObject(
    operation,
    copy => isMappingSource(copy) ? transform(copy) : copy,
    // Terms hold no operations, and are kept as they are
    original => 'termType' in original ? { continue: false, copy: false } : {},
  );
}
