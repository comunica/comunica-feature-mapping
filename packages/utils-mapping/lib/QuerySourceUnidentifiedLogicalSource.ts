import type { IQuerySourceUnidentifiedExpanded } from '@comunica/types';

/**
 * The type of the query sources that are logical sources of a mapping.
 */
export const QUERY_SOURCE_TYPE_LOGICAL_SOURCE = 'logicalSource';

/**
 * An unidentified logical source of a mapping: non-RDF data, and the language to select values in it.
 */
export interface IQuerySourceUnidentifiedLogicalSource extends IQuerySourceUnidentifiedExpanded {
  type: typeof QUERY_SOURCE_TYPE_LOGICAL_SOURCE;
  /**
   * The URL or path of the data to read.
   * @example `file:///data/people.csv`
   */
  value: string;
  /**
   * The IRI of the language that iterators and references on the data are written in.
   * @example `http://w3id.org/rml/JSONPath`
   */
  referenceFormulation: string;
}
