import { IriValidationStrategy, validateIri } from 'validate-iri';

/**
 * The ranges of ucschar of RFC 3987: each plane up to its noncharacters, except the tags and variation selectors.
 */
const UCSCHAR_RANGES = [
  '\\u{A0}-\\u{D7FF}',
  '\\u{F900}-\\u{FDCF}',
  '\\u{FDF0}-\\u{FFEF}',
  ...Array.from({ length: 13 }, (_, index) => {
    const plane = (index + 1).toString(16);
    return `\\u{${plane}0000}-\\u{${plane}FFFD}`;
  }),
  '\\u{E1000}-\\u{EFFFD}',
];

/**
 * The characters that are not unreserved in an IRI (iunreserved of RFC 3987).
 */
const IRI_RESERVED_CHARACTER = new RegExp(`[^\\w\\-.~${UCSCHAR_RANGES.join('')}]`, 'gu');

const TEXT_ENCODER = new TextEncoder();
const ENCODED_CHARACTERS = new Map<string, string>();

/**
 * Percent-encode a single character, which is remembered as data repeats the same few reserved characters.
 * @param character The character to encode.
 * @return The percent-encoded bytes of the UTF-8 encoding of the character.
 */
function encodeCharacter(character: string): string {
  let encoded = ENCODED_CHARACTERS.get(character);
  if (encoded === undefined) {
    encoded = [ ...TEXT_ENCODER.encode(character) ]
      .map(byte => `%${byte.toString(16).toUpperCase().padStart(2, '0')}`).join('');
    ENCODED_CHARACTERS.set(character, encoded);
  }
  return encoded;
}

/**
 * Percent-encode the characters that are not unreserved in an IRI.
 * Unlike ENCODE_FOR_URI, it keeps non-ASCII characters.
 * @param value The string to encode.
 * @return The encoded string, which can be used in any part of an IRI.
 */
export function encodeForIri(value: string): string {
  return value.replaceAll(IRI_RESERVED_CHARACTER, encodeCharacter);
}

/**
 * Percent-encode everything except the unreserved characters A-Z a-z 0-9 - _ . ~, as ENCODE_FOR_URI does.
 * @param value The string to encode.
 * @return The encoded string.
 */
export function encodeForUri(value: string): string {
  // The function encodeURIComponent throws on a lone surrogate, which TextEncoder replaces,
  // and it leaves ! ' ( ) * as they are
  return encodeURIComponent(value.replaceAll(/[\uD800-\uDFFF]/gu, '�'))
    .replaceAll(/[!'()*]/gu, encodeCharacter);
}

/**
 * An encoding of the to-iri function: how it encodes referenced values, and what it checks the result to be.
 */
export interface IIriValueEncoding {
  /**
   * Encodes a referenced value, if the encoding does.
   */
  encode?: (value: string) => string;
  /**
   * If the result must be a valid absolute IRI (RFC 3987) or URI (RFC 3986), or neither, as for an unsafe IRI.
   */
  checkAs?: 'IRI' | 'URI';
}

/**
 * The name of an encoding of the to-iri function.
 */
export type IriValueEncoding = 'iri' | 'uri' | 'unencoded-iri' | 'unencoded-uri' | 'unsafe';

/**
 * The encodings of the to-iri function by name: iri and uri encode the referenced values of an rml:IRI or rml:URI
 * template, unencoded-iri and unencoded-uri insert them as is, as for a reference, and unsafe neither encodes nor
 * checks, as for the unsafe term types.
 * Not checking an unsafe IRI follows the test cases of RML-Core instead of its term generation rules, as the function
 * toUnsafeIRI of the RML algebra explains.
 */
export const IRI_VALUE_ENCODINGS: Record<IriValueEncoding, IIriValueEncoding> = {
  iri: { encode: encodeForIri, checkAs: 'IRI' },
  uri: { encode: encodeForUri, checkAs: 'URI' },
  'unencoded-iri': { checkAs: 'IRI' },
  'unencoded-uri': { checkAs: 'URI' },
  unsafe: {},
};

/**
 * The scheme that an IRI starts with, by which an IRI that is not checked is taken to be absolute.
 */
const IRI_SCHEME = /^[a-z][\d+.a-z-]*:/iu;

/**
 * The characters of a URI, which are those of an IRI without the non-ASCII ucschar and iprivate of RFC 3987.
 */
const URI_CHARACTERS = /^[!-~]*$/u;

/**
 * Check if an IRI is a valid absolute IRI, or a valid absolute URI, which is an IRI of ASCII characters only.
 * @param iri The IRI.
 * @param checkAs If it must be an IRI or a URI.
 * @return If it is valid.
 */
function isValidAbsoluteIri(iri: string, checkAs: 'IRI' | 'URI'): boolean {
  return validateIri(iri, IriValidationStrategy.Pragmatic) === undefined &&
    (checkAs === 'IRI' || URI_CHARACTERS.test(iri));
}

/**
 * Make a value an absolute IRI, as the toIRI and toURI functions of the RML algebra and the term generation rules of
 * RML-Core: a value that is not valid by itself is prepended with the base IRI, which is not IRI resolution.
 * @param value An absolute or relative IRI.
 * @param baseIRI The IRI to prepend to a relative IRI.
 * @param checkAs If the result must be a valid absolute IRI or URI. If neither, only a value without scheme is
 *   taken to be relative.
 * @return The absolute IRI.
 * @throws Error if the result is not valid, which is not an expression error, so that it fails the query.
 */
export function toAbsoluteIri(value: string, baseIRI: string, checkAs: IIriValueEncoding['checkAs']): string {
  // A value without scheme is no valid absolute IRI, so only one of both IRIs is ever checked if the result is valid
  const hasScheme = IRI_SCHEME.test(value);
  if (hasScheme && (!checkAs || isValidAbsoluteIri(value, checkAs))) {
    return value;
  }
  const iri = `${baseIRI}${value}`;
  if (checkAs && !isValidAbsoluteIri(iri, checkAs)) {
    // A value with a scheme is not valid by itself, whatever its base IRI is
    throw new Error(`The mapping generates the invalid ${checkAs} '${hasScheme ? value : iri}'`);
  }
  return iri;
}

/**
 * Get the encoding of the to-iri function by name.
 * @param name The name of the encoding.
 * @return The encoding, or undefined for another name, such as one that objects inherit.
 */
export function getIriValueEncoding(name: string): IIriValueEncoding | undefined {
  return Object.hasOwn(IRI_VALUE_ENCODINGS, name) ? IRI_VALUE_ENCODINGS[<IriValueEncoding> name] : undefined;
}

/**
 * Get the values that {@link encodeForIri} or {@link encodeForUri} encodes as a text.
 * @param encoded The encoded text.
 * @param encode The encoding, if any, without which a value is the text itself.
 * @return None, the only one, or two of several, as both encode a lone surrogate as the replacement character.
 */
export function getValuesEncodedAs(encoded: string, encode?: (value: string) => string): string[] {
  if (!encode) {
    return [ encoded ];
  }
  let decoded: string;
  try {
    decoded = decodeURIComponent(encoded);
  } catch {
    return [];
  }
  if (encode(decoded) !== encoded) {
    return [];
  }
  return decoded.includes('\uFFFD') ? [ decoded, decoded.replace('\uFFFD', '\uD800') ] : [ decoded ];
}
