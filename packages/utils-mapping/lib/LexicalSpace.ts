import { RDF_LANG_STRING } from '@traqula/algebra-rml-alpha';
import { xsd } from './cpVars/rdfDatatypes';

// The lexical representations of XML Schema Definition Language (XSD) 1.1 Part 2: Datatypes
const DECIMAL = String.raw`[+-]?(?:\d+(?:\.\d*)?|\.\d+)`;
const DATE = String.raw`(-?(?:[1-9]\d{3,}|0\d{3}))-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])`;
const TIME = String.raw`(?:(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?|24:00:00(?:\.0+)?)`;
const TIME_ZONE = String.raw`(?:Z|[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00))?`;

/**
 * The lexical space of each validatable datatype of RML, which are those of Table 1 of RML-Core.
 */
const LEXICAL_SPACES = new Map<string, RegExp>([
  [ `${xsd}hexBinary`, /^(?:[\dA-Fa-f]{2})*$/u ],
  [ `${xsd}decimal`, new RegExp(`^${DECIMAL}$`, 'u') ],
  [ `${xsd}integer`, /^[+-]?\d+$/u ],
  [ `${xsd}double`, new RegExp(String.raw`^(?:${DECIMAL}(?:[Ee][+-]?\d+)?|[+-]?INF|NaN)$`, 'u') ],
  [ `${xsd}boolean`, /^(?:true|false|1|0)$/u ],
  [ `${xsd}date`, new RegExp(`^${DATE}${TIME_ZONE}$`, 'u') ],
  [ `${xsd}time`, new RegExp(`^${TIME}${TIME_ZONE}$`, 'u') ],
  [ `${xsd}dateTime`, new RegExp(`^${DATE}T${TIME}${TIME_ZONE}$`, 'u') ],
]);

/** The datatypes that have no ill-typed literals, as any string is in their lexical space. */
const DATATYPES_OF_ANY_STRING = new Set<string>([ `${xsd}string`, RDF_LANG_STRING ]);

/**
 * Check if a literal is well-typed, as RML-Core asks of a literal with a datatype that overrides its natural one.
 * @param value The lexical form of the literal.
 * @param datatype The IRI of its datatype.
 * @return If the lexical form is in the lexical space of the datatype, or the datatype is not validatable.
 */
export function isWellTyped(value: string, datatype: string): boolean {
  const match = LEXICAL_SPACES.get(datatype)?.exec(value);
  if (match === undefined) {
    return true;
  }
  if (match === null) {
    return false;
  }
  // A date also needs a day that its month has, and only a date has capture groups
  const [ , year, month, day ] = match.map(Number);
  return day === undefined || day <= new Date(Date.UTC(2000 + (year % 400), month, 0)).getUTCDate();
}

/**
 * Check if a literal is known to be well-typed, where {@link isWellTyped} also accepts one that it can not validate.
 * @param value The lexical form of the literal.
 * @param datatype The IRI of its datatype.
 * @return If it is, which is false for a datatype that is not validatable and may have ill-typed literals.
 */
export function isKnownWellTyped(value: string, datatype: string): boolean {
  return DATATYPES_OF_ANY_STRING.has(datatype) || (LEXICAL_SPACES.has(datatype) && isWellTyped(value, datatype));
}
