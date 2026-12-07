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
 * The data of a logical source, and the iterator that selects its records.
 */
export interface MappingLogicalSource {
  /**
   * The URL or path of the data.
   */
  sourceUrl: string;
  /**
   * The IRI of the language of the iterator and the references.
   */
  referenceFormulation: string;
  /**
   * An expression in the reference formulation that selects the records in the data.
   * Reference formulations with a fixed notion of records, such as the rows of CSV, need none.
   * @example `$.people[*]` for JSONPath.
   */
  iterator?: string;
}

/**
 * The SOURCE operation, the source operator of the RML algebra with a variable per attribute, see the
 * algebra-equivalence.md of @comunica/actor-query-parse-rml.
 * It names its logical source, and the query source identified for that logical source evaluates it, once assigned.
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
}
export type MappingSource = Algebra.Opened<MappingSourceUnopened>;
