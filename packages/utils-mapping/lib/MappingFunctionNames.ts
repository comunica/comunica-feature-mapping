/**
 * The prefix of the names of the functions of mappings, followed by the name of an RML algebra function without one of
 * its own.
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
 * an IRI, the iriSafe function of the RML algebra.
 */
export const FUNCTION_MAPPING_IRI_SAFE = `${FUNCTION_MAPPING_PREFIX}iriSafe`;
