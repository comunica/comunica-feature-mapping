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
 * The characters that are unreserved in an IRI (iunreserved of RFC 3987), as the inside of a character class.
 */
const IRI_UNRESERVED_CHARACTERS = `\\w\\-.~${UCSCHAR_RANGES.join('')}`;

/**
 * The characters that are not unreserved in an IRI.
 */
const IRI_RESERVED_CHARACTER = new RegExp(`[^${IRI_UNRESERVED_CHARACTERS}]`, 'gu');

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
   * The source of a regular expression character class, in Unicode mode, of the characters that an encoded value can
   * hold, if the encoding encodes.
   */
  encodedCharacterClass?: string;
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
  // An encoded value keeps its unreserved characters, and has a percent sign and hexadecimal digits for the others
  iri: { encode: encodeForIri, encodedCharacterClass: `[%${IRI_UNRESERVED_CHARACTERS}]`, checkAs: 'IRI' },
  uri: { encode: encodeForUri, encodedCharacterClass: String.raw`[%\w\-.~]`, checkAs: 'URI' },
  'unencoded-iri': { checkAs: 'IRI' },
  'unencoded-uri': { checkAs: 'URI' },
  unsafe: {},
};
