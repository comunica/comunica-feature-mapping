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
 * The encoders of referenced values in an IRI, by the name of the encoding that the to-iri function takes.
 * Neither none nor unsafe encodes, and the to-iri function does not check an IRI with unsafe values either.
 */
export const IRI_VALUE_ENCODERS = {
  iri: encodeForIri,
  uri: encodeForUri,
  none: undefined,
  unsafe: undefined,
};

/**
 * The name of an encoding of referenced values in an IRI.
 */
export type IriValueEncoding = keyof typeof IRI_VALUE_ENCODERS;
