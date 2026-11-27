/**
 * The characters that are not unreserved in an IRI (iunreserved of RFC 3987).
 */
const IRI_RESERVED_CHARACTER =
  /[^\w\-.~\u{A0}-\u{D7FF}\u{F900}-\u{FDCF}\u{FDF0}-\u{FFEF}\u{10000}-\u{EFFFD}]/gu;

/**
 * Percent-encode the characters that are not unreserved in an IRI.
 * Unlike ENCODE_FOR_URI, it keeps non-ASCII characters.
 * @param value The string to encode.
 * @return The encoded string, which can be used in any part of an IRI.
 */
export function encodeForIri(value: string): string {
  return value.replaceAll(IRI_RESERVED_CHARACTER, character => [ ...new TextEncoder().encode(character) ]
    .map(byte => `%${byte.toString(16).toUpperCase().padStart(2, '0')}`).join(''));
}
