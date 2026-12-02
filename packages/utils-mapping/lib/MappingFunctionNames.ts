/**
 * The name of the function that creates a blank node from a value.
 */
export const FUNCTION_INTERNAL_BLANK_NODE = 'internal://blank';
/**
 * The name of the function that generates an IRI from a base IRI and the parts of its value,
 * and fails if the result is not a valid IRI.
 */
export const FUNCTION_MAPPING_TO_IRI = 'internal://mapping/to-iri';
/**
 * The name of the function that generates a literal from a datatype IRI and the parts of its value.
 */
export const FUNCTION_MAPPING_TO_LITERAL = 'internal://mapping/to-literal';
/**
 * The name of the function that generates a language-tagged string from a language tag and the parts of its value,
 * and fails if the language tag is not well-formed.
 */
export const FUNCTION_MAPPING_TO_LANGSTR = 'internal://mapping/to-langstr';
