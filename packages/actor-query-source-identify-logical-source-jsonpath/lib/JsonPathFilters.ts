import { parse } from 'jsonpathly';

export type JsonPathQuery = NonNullable<ReturnType<typeof parse>>;
export type JsonPathSubscript = NonNullable<JsonPathQuery['next']>;
type JsonPathSelector = JsonPathSubscript['value'];
type JsonPathFilterSelector = Extract<Extract<JsonPathSelector, { type: 'bracketExpression' }>['value'], {
  type: 'filterExpression';
}>;
export type JsonPathFilter = JsonPathFilterSelector['value'];
export type JsonValue = string | number | boolean;

/**
 * Parse a JSONPath query.
 * @param query The query.
 * @return The syntax tree, or undefined for an invalid query, which is rejected once it is evaluated.
 */
export function parseJsonPath(query: string): JsonPathQuery | undefined {
  return parse(query, { hideExceptions: true }) ?? undefined;
}

/**
 * Check if a query selects at most one value: a singular query of RFC 9535, with only name and index selectors.
 * @param query The query.
 * @return If it is singular.
 */
export function isSingularQuery(query: JsonPathQuery): boolean {
  for (let subscript = query.next; subscript; subscript = subscript.next) {
    const selector = subscript.value;
    if (selector.type !== 'bracketMember' && (selector.type !== 'dot' || selector.value.type === 'wildcard')) {
      return false;
    }
  }
  return true;
}

/**
 * Check if a query ends with a wildcard selector, which a filter selector can replace.
 * @param query The query.
 * @return If its last selector is a child or descendant wildcard.
 */
export function endsWithWildcard(query: JsonPathQuery): boolean {
  let subscript = query.next;
  while (subscript?.next) {
    subscript = subscript.next;
  }
  if (!subscript) {
    return false;
  }
  const selector = subscript.value;
  const childSelector = selector.type === 'dotdot' ? selector.value : selector;
  return childSelector.type === 'wildcard' ||
    ((childSelector.type === 'dot' || childSelector.type === 'bracketExpression') &&
      childSelector.value.type === 'wildcard');
}

/**
 * Replace the wildcard selector that a query ends with by a filter selector.
 * @param query A query that ends with a wildcard.
 * @param filter The filter.
 * @return The query with the filter selector.
 */
export function replaceLastWildcard(query: JsonPathQuery, filter: JsonPathFilter): JsonPathQuery {
  const filterSelector: JsonPathSelector = {
    type: 'bracketExpression',
    value: { type: 'filterExpression', value: filter },
  };
  const replace = (subscript: JsonPathSubscript): JsonPathSubscript => subscript.next ?
      { ...subscript, next: replace(subscript.next) } :
      {
        ...subscript,
        value: subscript.value.type === 'dotdot' ? { type: 'dotdot', value: filterSelector } : filterSelector,
      };
  return { ...query, next: replace(query.next!) };
}

/**
 * Create the filter that the value at a relative path equals one of the given JSON values.
 * @param relativePath The selectors from the filtered node to the value, or null for the node itself.
 * @param values The JSON values, of which there is at least one.
 * @return The disjunction of the equalities.
 */
export function createEqualityFilter(relativePath: JsonPathSubscript | null, values: JsonValue[]): JsonPathFilter {
  return values
    .map<JsonPathFilter>(value => ({
      type: 'comparator',
      operator: 'eq',
      left: { type: 'current', next: relativePath },
      right: <Extract<JsonPathFilter, { type: 'value' }>> { type: 'value', subtype: typeof value, value },
    }))
    .reduce((left, right) => ({ type: 'logicalExpression', operator: 'or', left, right }));
}

/**
 * Combine filters into one that holds if all of them hold.
 * @param filters The filters, of which there is at least one.
 * @return The conjunction of the filters.
 */
export function conjoinFilters(filters: JsonPathFilter[]): JsonPathFilter {
  return filters.length === 1 ?
    filters[0] :
    filters
      .map<JsonPathFilter>(filter => ({ type: 'groupExpression', value: filter }))
      .reduce((left, right) => ({ type: 'logicalExpression', operator: 'and', left, right }));
}
