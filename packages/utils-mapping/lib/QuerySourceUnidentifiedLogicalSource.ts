import type { IQuerySourceUnidentifiedExpanded, QuerySourceUnidentifiedExpanded } from '@comunica/types';
import { RmlAlgebra } from '@traqula/algebra-rml-alpha';
import type { MappingSource } from './Algebra';

/**
 * The type of the query sources that are logical sources of a mapping.
 */
export const QUERY_SOURCE_TYPE_LOGICAL_SOURCE = 'logicalSource';

/**
 * An unidentified logical source of a mapping: data such as a CSV file or a SPARQL endpoint, and the language to
 * select values in it.
 */
export interface IQuerySourceUnidentifiedLogicalSource extends IQuerySourceUnidentifiedExpanded {
  type: typeof QUERY_SOURCE_TYPE_LOGICAL_SOURCE;
  /**
   * How the data is accessed.
   */
  sourceType: RmlAlgebra.SourceTypes;
  /**
   * The URL or path of the data to read, or the URL of the SPARQL endpoint.
   * @example `file:///data/people.csv`
   */
  value: string;
  /**
   * The IRI of the language that iterators and references on the data are written in.
   * @example `http://w3id.org/rml/JSONPath`
   */
  referenceFormulation: string;
  /**
   * The expression that selects the records in the data, if the reference formulation needs one.
   * @example `$.people[*]` for JSONPath, or a SELECT query for SPARQL results
   */
  iterator?: string;
}

const SOURCE_TYPES: ReadonlySet<unknown> = new Set(Object.values(RmlAlgebra.SourceTypes));

/**
 * Check if an unidentified query source is a logical source of a mapping.
 * @param querySource An unidentified query source.
 * @return If it has the type of logical sources, a source type, the URL of its data, and a reference formulation.
 */
export function isQuerySourceUnidentifiedLogicalSource(
  querySource: QuerySourceUnidentifiedExpanded,
): querySource is IQuerySourceUnidentifiedLogicalSource {
  return querySource.type === QUERY_SOURCE_TYPE_LOGICAL_SOURCE &&
    'sourceType' in querySource &&
    SOURCE_TYPES.has(querySource.sourceType) &&
    typeof querySource.value === 'string' &&
    'referenceFormulation' in querySource &&
    typeof querySource.referenceFormulation === 'string';
}

/**
 * Get the logical source that a SOURCE operation reads, to identify as a query source.
 * @param mappingSource The SOURCE operation.
 * @return The logical source, with the context to read it with, if the operation has one.
 */
export function getUnidentifiedLogicalSource(mappingSource: MappingSource): IQuerySourceUnidentifiedLogicalSource {
  return {
    type: QUERY_SOURCE_TYPE_LOGICAL_SOURCE,
    sourceType: mappingSource.sourceType,
    value: mappingSource.sourceUrl,
    referenceFormulation: mappingSource.referenceFormulation,
    iterator: mappingSource.iterator,
    context: mappingSource.metadata?.sourceContext,
  };
}
