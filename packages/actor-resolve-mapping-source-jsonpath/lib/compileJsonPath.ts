import { parse, query, stringify } from 'jsonpathly';

/**
 * Evaluates one JSONPath query on JSON values.
 */
export type JsonPathEvaluator = (json: unknown) => unknown[];

/**
 * A node of a JSONPath query that jsonpathly parsed.
 */
type JsonPathNode = NonNullable<Parameters<typeof stringify>[0]>;

/**
 * A selector that is evaluated without jsonpathly: a name, an index or a wildcard.
 */
type SimpleSelector =
  { type: 'identifier' | 'stringLiteral'; value: string } |
  { type: 'numericLiteral'; value: number } |
  { type: 'wildcard' };

const RFC_9535_COMPARISON_OPERATORS = new Set([ 'eq', 'ne', 'lt', 'le', 'gt', 'ge' ]);
const RFC_9535_LITERAL_TYPES = new Set([ 'string', 'number', 'boolean', 'null' ]);
const SIMPLE_SELECTOR_TYPES = new Set([ 'identifier', 'stringLiteral', 'numericLiteral', 'wildcard' ]);

/**
 * Compile a JSONPath query, rejecting the extensions of jsonpathly that RFC 9535 does not define.
 * jsonpathly parses a query again on every evaluation, so a query of names, indexes and wildcards is evaluated here.
 * @param jsonPath The JSONPath query, as defined by RFC 9535.
 * @return A function that gives the values that the query selects in a JSON value.
 * @throws Error for an invalid query.
 */
export function compileJsonPath(jsonPath: string): JsonPathEvaluator {
  const root = <JsonPathNode & { type: 'root' }> parse(jsonPath);
  const extension = findExtension(root);
  if (extension) {
    throw new Error(`RFC 9535 does not define "${stringify(extension)}"`);
  }
  const segments = getSimpleSegments(root);
  if (!segments) {
    return json => <unknown[]> query(json, jsonPath, { returnArray: true });
  }
  return (json) => {
    let nodes = [ json ];
    for (const selectors of segments) {
      const selected: unknown[] = [];
      for (const node of nodes) {
        for (const selector of selectors) {
          select(node, selector, selected);
        }
      }
      nodes = selected;
    }
    return nodes;
  };
}

/**
 * Find a construct of a parsed JSONPath query that jsonpathly offers on top of RFC 9535.
 * @param node A node of the parsed query, or a list of nodes.
 * @param parent The node that contains the node.
 * @return The node that has the construct, or undefined if the query only uses RFC 9535.
 */
function findExtension(node: unknown, parent?: JsonPathNode): JsonPathNode | undefined {
  if (typeof node !== 'object' || node === null) {
    return undefined;
  }
  if (Array.isArray(node)) {
    for (const child of node) {
      const extension = findExtension(child, parent);
      if (extension) {
        return extension;
      }
    }
    return undefined;
  }
  const element = <JsonPathNode> node;
  switch (element.type) {
    case 'operation':
    case 'groupOperation':
      return element;
    case 'comparator':
      if (!RFC_9535_COMPARISON_OPERATORS.has(element.operator)) {
        return element;
      }
      break;
    case 'value':
      return RFC_9535_LITERAL_TYPES.has(element.subtype) ? undefined : element;
    case 'identifier':
      // An unquoted name is only allowed after a dot
      if (parent?.type !== 'dot' && parent?.type !== 'dotdot') {
        return parent;
      }
      break;
    default:
      break;
  }
  return findExtension(Object.values(element), element);
}

/**
 * Get the selectors of each segment of a parsed JSONPath query, if it only has simple selectors.
 * @param root The parsed query.
 * @return The selectors of each segment, or undefined if a segment is a descendant segment or has another selector.
 */
function getSimpleSegments(root: JsonPathNode & { type: 'root' }): SimpleSelector[][] | undefined {
  const segments: SimpleSelector[][] = [];
  for (let subscript = root.next; subscript; subscript = subscript.next) {
    const { type, value } = subscript.value;
    const selectors = value.type === 'unions' ? value.values : [ value ];
    if (type === 'dotdot' || !selectors.every(isSimpleSelector)) {
      return undefined;
    }
    segments.push(selectors);
  }
  return segments;
}

/**
 * Check whether a selector can be evaluated without jsonpathly.
 * @param selector A selector of a parsed JSONPath query.
 * @return If the selector is a name, an index or a wildcard.
 */
function isSimpleSelector(selector: Pick<JsonPathNode, 'type'>): selector is SimpleSelector {
  return SIMPLE_SELECTOR_TYPES.has(selector.type);
}

/**
 * Select the values of a JSON value that a simple selector selects, as RFC 9535 defines.
 * @param json The JSON value.
 * @param selector The selector.
 * @param selected The list to add the selected values to.
 */
function select(json: unknown, selector: SimpleSelector, selected: unknown[]): void {
  const isObject = typeof json === 'object' && json !== null && !Array.isArray(json);
  switch (selector.type) {
    case 'wildcard':
      if (Array.isArray(json) || isObject) {
        // Pushing one value at a time, as spreading a long array overflows the stack
        for (const child of Object.values(json)) {
          selected.push(child);
        }
      }
      break;
    case 'numericLiteral':
      if (Array.isArray(json)) {
        const index = selector.value < 0 ? json.length + selector.value : selector.value;
        if (index >= 0 && index < json.length) {
          selected.push(json[index]);
        }
      }
      break;
    default:
      if (isObject && Object.hasOwn(json, selector.value)) {
        selected.push((<Record<string, unknown>> json)[selector.value]);
      }
  }
}
