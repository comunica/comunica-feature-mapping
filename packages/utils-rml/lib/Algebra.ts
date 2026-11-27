import type { Algebra } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';
import type { TypesRml } from './TypesRml';

/**
 * A reference of an RML logical source, and the variable its values are bound to.
 */
export interface RmlLogicalSourceReference {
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
 * It returns one solution per combination of referenced values, for each record the iterator selects in the source.
 * https://arxiv.org/abs/2503.10385
 */
export interface RmlLogicalSourceUnopened extends Algebra.BaseOperation {
  type: TypesRml.RML_LOGICAL_SOURCE;
  /**
   * The URL or path of the data to read.
   * @example `file:///data/people.csv`
   */
  sourceUrl: string;
  /**
   * The IRI of the language that the iterator and the references are written in.
   * @example `http://w3id.org/rml/JSONPath`
   */
  referenceFormulation: string;
  /**
   * An expression in the reference formulation that selects the records in the data.
   * Reference formulations with a fixed notion of records, such as the rows of CSV, need none.
   * @example `$.people[*]` for JSONPath.
   */
  iterator?: string;
  /**
   * The references to evaluate on each record, with the variables that this operation binds their values to.
   */
  references: RmlLogicalSourceReference[];
}
export type RmlLogicalSource = Algebra.Opened<RmlLogicalSourceUnopened>;
