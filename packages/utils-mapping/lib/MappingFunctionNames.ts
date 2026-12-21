import { blankNodeRange, iriRange, literalRange, objectRange, RangeSet } from './cpVars/RangeSet';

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
 * The term types a mapping function takes and gives. It gives the same term for the same arguments, and a term for
 * arguments in its domain: it fails the query rather than give no term.
 */
export interface MappingFunctionSignature {
  /** The term types of the arguments it gives a term for; it takes the string value of an IRI or literal. */
  domain: RangeSet;
  /** The term types it gives. */
  range: RangeSet;
}

/** The term types an argument has its string value read of. */
export const stringValuedRange = RangeSet.join([ iriRange, literalRange ]);

/**
 * The signature of each mapping function.
 */
export const MAPPING_FUNCTION_SIGNATURES: ReadonlyMap<string, MappingFunctionSignature> = new Map([
  [ FUNCTION_INTERNAL_BLANK_NODE, { domain: objectRange, range: blankNodeRange }],
  [ FUNCTION_MAPPING_TO_IRI, { domain: stringValuedRange, range: iriRange }],
  [ FUNCTION_MAPPING_TO_LITERAL, { domain: stringValuedRange, range: literalRange }],
  [ FUNCTION_MAPPING_TO_LANGSTR, { domain: stringValuedRange, range: literalRange }],
  [ FUNCTION_MAPPING_IRI_SAFE, { domain: stringValuedRange, range: literalRange }],
]);
