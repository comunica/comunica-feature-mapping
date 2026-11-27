/**
 * The name of the function that creates a blank node from a value.
 */
export const FUNCTION_INTERNAL_BLANK_NODE = 'internal://blank';
/**
 * The name of the function that resolves a value against a base IRI, and fails if the result is not a valid IRI.
 */
export const FUNCTION_RML_TO_IRI = 'internal://rml/to-iri';
/**
 * The name of the function that percent-encodes the characters that are not allowed everywhere in an IRI.
 */
export const FUNCTION_RML_ENCODE_FOR_IRI = 'internal://rml/encode-for-iri';
/**
 * The name of the function that generates the IRI of a template from its base IRI, fixed texts and references.
 */
export const FUNCTION_RML_TEMPLATE_IRI = 'internal://rml/template-iri';
