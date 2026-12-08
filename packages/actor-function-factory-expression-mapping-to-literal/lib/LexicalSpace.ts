import { TypeURL } from '@comunica/utils-expression-evaluator';

// The lexical representations of XML Schema Definition Language (XSD) 1.1 Part 2: Datatypes
const DECIMAL = String.raw`[+-]?(?:\d+(?:\.\d*)?|\.\d+)`;
const DATE = String.raw`(-?(?:[1-9]\d{3,}|0\d{3}))-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])`;
const TIME = String.raw`(?:(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?|24:00:00(?:\.0+)?)`;
const TIME_ZONE = String.raw`(?:Z|[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00))?`;

/**
 * The lexical space of each validatable datatype of RML, which are those of Table 1 of RML-Core.
 */
const LEXICAL_SPACES = new Map<string, RegExp>([
  [ 'http://www.w3.org/2001/XMLSchema#hexBinary', /^(?:[\dA-Fa-f]{2})*$/u ],
  [ TypeURL.XSD_DECIMAL, new RegExp(`^${DECIMAL}$`, 'u') ],
  [ TypeURL.XSD_INTEGER, /^[+-]?\d+$/u ],
  [ TypeURL.XSD_DOUBLE, new RegExp(String.raw`^(?:${DECIMAL}(?:[Ee][+-]?\d+)?|[+-]?INF|NaN)$`, 'u') ],
  [ TypeURL.XSD_BOOLEAN, /^(?:true|false|1|0)$/u ],
  [ TypeURL.XSD_DATE, new RegExp(`^${DATE}${TIME_ZONE}$`, 'u') ],
  [ TypeURL.XSD_TIME, new RegExp(`^${TIME}${TIME_ZONE}$`, 'u') ],
  [ TypeURL.XSD_DATE_TIME, new RegExp(`^${DATE}T${TIME}${TIME_ZONE}$`, 'u') ],
]);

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
