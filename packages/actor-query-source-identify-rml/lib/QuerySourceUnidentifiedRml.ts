import type { IQuerySourceUnidentifiedExpanded, QuerySourceUnidentifiedExpanded } from '@comunica/types';

/**
 * The description of an RML mapping as a query source, as a user writes it in `sources`:
 * `{ type: 'rml', value: <mapping url> }`, with the options that only mappings have.
 * `ActorQuerySourceIdentifyRml` claims the sources of this type, and identifies them as a `QuerySourceRml`.
 */

/**
 * The type of the query sources that are RML mappings.
 */
export const QUERY_SOURCE_TYPE_RML = 'rml';

/**
 * An unidentified RML mapping, of which the generated quads are queried without materializing them.
 */
export interface IQuerySourceUnidentifiedRml extends IQuerySourceUnidentifiedExpanded {
  type: typeof QUERY_SOURCE_TYPE_RML;
  /**
   * The URL or path of the mapping.
   * @example `https://example.org/mapping.ttl`
   */
  value: string;
  /**
   * The IRI to resolve generated relative IRIs against, which is the URL of the mapping by default.
   */
  baseIRI?: string;
  /**
   * The scope of the generated blank nodes, which is the URL of the mapping by default.
   * Mappings with the same scope generate the same blank node for the same value.
   */
  blankNodeScope?: string;
  /**
   * If a quad is matched once per record that generates it, instead of once.
   * This saves removing duplicates, which keeps all solutions of a pattern in memory. It is off by default.
   */
  asVirtualBag?: boolean;
}

/**
 * Check if an unidentified query source is an RML mapping.
 * @param querySource An unidentified query source.
 * @return If it has the type of mappings, and the URL of a mapping as value.
 */
export function isQuerySourceUnidentifiedRml(
  querySource: QuerySourceUnidentifiedExpanded,
): querySource is IQuerySourceUnidentifiedRml {
  return querySource.type === QUERY_SOURCE_TYPE_RML && typeof querySource.value === 'string';
}
