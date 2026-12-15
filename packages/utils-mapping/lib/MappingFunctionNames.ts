import type { RangeSet } from './cpVars/RangeSet';
import { blankNodeRange, iriRange, literalRange } from './cpVars/RangeSet';

/**
 * The prefix of the names of the dedicated functions of mappings.
 */
export const FUNCTION_MAPPING_PREFIX = 'internal://mapping/';
/**
 * The name of the function that creates a blank node from a value.
 */
export const FUNCTION_INTERNAL_BLANK_NODE = 'internal://blank';
/**
 * The name of the function that generates an IRI from a base IRI and the parts of its value,
 * and fails if the result is not a valid IRI.
 */
export const FUNCTION_MAPPING_TO_IRI = `${FUNCTION_MAPPING_PREFIX}to-iri`;
/**
 * The name of the function that generates a literal from a datatype IRI and the parts of its value.
 */
export const FUNCTION_MAPPING_TO_LITERAL = `${FUNCTION_MAPPING_PREFIX}to-literal`;
/**
 * The name of the function that generates a language-tagged string from a language tag and the parts of its value,
 * and fails if the language tag is not well-formed.
 */
export const FUNCTION_MAPPING_TO_LANGSTR = `${FUNCTION_MAPPING_PREFIX}to-langstr`;
/**
 * The name of the function that percent-encodes the string value of its argument outside the iunreserved characters of
 * an IRI.
 */
export const FUNCTION_MAPPING_IRI_SAFE = `${FUNCTION_MAPPING_PREFIX}iri-safe`;

/**
 * The term types each mapping function gives. A mapping function gives the same term for the same arguments.
 */
export const MAPPING_FUNCTION_RANGES: ReadonlyMap<string, RangeSet> = new Map([
  [ FUNCTION_INTERNAL_BLANK_NODE, blankNodeRange ],
  [ FUNCTION_MAPPING_TO_IRI, iriRange ],
  [ FUNCTION_MAPPING_TO_LITERAL, literalRange ],
  [ FUNCTION_MAPPING_TO_LANGSTR, literalRange ],
  [ FUNCTION_MAPPING_IRI_SAFE, literalRange ],
]);

/**
 * The mapping functions that read each argument only through its string value, so that arguments with the same string
 * value give the same result.
 */
export const MAPPING_FUNCTIONS_OF_STRING_VALUES: ReadonlySet<string> = new Set([
  FUNCTION_MAPPING_TO_IRI,
  FUNCTION_MAPPING_TO_LITERAL,
  FUNCTION_MAPPING_TO_LANGSTR,
  FUNCTION_MAPPING_IRI_SAFE,
]);

/**
 * The index of the first part of each mapping function whose result has the concatenated string values of its parts
 * as string value.
 */
export const MAPPING_FUNCTION_FIRST_PARTS: ReadonlyMap<string, number> = new Map([
  [ FUNCTION_MAPPING_TO_LITERAL, 1 ],
  [ FUNCTION_MAPPING_TO_LANGSTR, 1 ],
]);
