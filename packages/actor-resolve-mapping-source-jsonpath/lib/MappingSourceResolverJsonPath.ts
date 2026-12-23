import type {
  IMappingReferenceFacts,
  IMappingSourceData,
  IMappingSourceRecords,
  IMappingSourceResolver,
  MappingReferencedValues,
} from '@comunica/bus-resolve-mapping-source';
import { KeysInitQuery } from '@comunica/context-entries';
import type { ComunicaDataFactory } from '@comunica/types';
import type * as RDF from '@rdfjs/types';
import type { AsyncIterator } from 'asynciterator';
import { ArrayIterator } from 'asynciterator';
import { parse, query } from 'jsonpathly';

const XSD_STRING = 'http://www.w3.org/2001/XMLSchema#string';
const XSD_BOOLEAN = 'http://www.w3.org/2001/XMLSchema#boolean';
const XSD_INTEGER = 'http://www.w3.org/2001/XMLSchema#integer';
const XSD_DOUBLE = 'http://www.w3.org/2001/XMLSchema#double';
/**
 * The natural datatypes of the JSON values, which {@link MappingSourceResolverJsonPath.toLiteral} gives a string, a
 * boolean, an integer and any other number, and which the resolver declares of every reference.
 */
const NATURAL_DATATYPES = [ XSD_STRING, XSD_BOOLEAN, XSD_INTEGER, XSD_DOUBLE ];
// An integer of 16 or more digits, outside a fraction or exponent, may not fit a number
const LONG_INTEGER = /(?:^|[^\d+.Ee-])-?\d{16}/u;
const INTEGER = /^-?\d+$/u;

/**
 * Evaluates one JSONPath query on JSON values.
 */
export type JsonPathEvaluator = (json: unknown) => unknown[];

/**
 * The resolver of the JSONPath reference formulation.
 * The iterator selects the records in a JSON document, and a reference selects values within a record,
 * both as RFC 9535 JSONPath queries.
 */
export class MappingSourceResolverJsonPath implements IMappingSourceResolver {
  /**
   * Declare of every JSONPath query the natural datatypes of JSON values, and of a singular one that it is
   * single-valued.
   * @param reference A JSONPath query.
   * @return The facts, a new object for each call.
   */
  public getReferenceFacts(reference: string): IMappingReferenceFacts {
    return {
      isSingleValued: MappingSourceResolverJsonPath.isSingularQuery(reference),
      naturalDatatypes: [ ...NATURAL_DATATYPES ],
    };
  }

  public async resolveRecords(mappingSourceData: IMappingSourceData): Promise<IMappingSourceRecords> {
    const { data, iterator, references, context } = mappingSourceData;
    const dataFactory: ComunicaDataFactory = context.getSafe(KeysInitQuery.dataFactory);
    // Invalid queries are rejected before the document is read
    const iteratorEvaluator = MappingSourceResolverJsonPath.createEvaluator(iterator ?? '$', 'iterator');
    const referenceEvaluators = references.map<[string, JsonPathEvaluator]>(reference =>
      [ reference, MappingSourceResolverJsonPath.createEvaluator(reference, 'reference') ]);

    // Read and parse the whole document, and select its records with the iterator
    // A character can be split over two chunks, so the decoder keeps incomplete characters. It also drops a BOM.
    const decoder = new TextDecoder();
    let document = '';
    for await (const chunk of data) {
      document += typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true });
    }
    document += decoder.decode();
    // String chunks bypass the decoder, so a BOM is removed here too
    const records = iteratorEvaluator(MappingSourceResolverJsonPath.parseJson(document.replace(/^\uFEFF/u, '')));

    // Evaluate the references on each record, when the record is read from the stream
    const referencedValues: AsyncIterator<MappingReferencedValues> = new ArrayIterator(records, { autoStart: false })
      .transform({
        autoStart: false,
        transform(record, done, push) {
          try {
            push(MappingSourceResolverJsonPath.getReferencedValues(record, referenceEvaluators, dataFactory));
          } catch (error: unknown) {
            referencedValues.destroy(<Error> error);
          }
          done();
        },
      });
    return { referencedValues, recordCount: { type: 'exact', value: records.length }};
  }

  /**
   * Parse a JSON document, keeping an integer that does not fit a number as a bigint.
   * @param document The JSON text.
   * @return The JSON value.
   */
  public static parseJson(document: string): unknown {
    // The reviver makes parsing several times slower, so it is only used if a long integer may occur
    if (!LONG_INTEGER.test(document)) {
      return JSON.parse(document);
    }
    return JSON.parse(document, (key, value: unknown, context?: { source?: string }) => {
      const source = context?.source;
      return source !== undefined && INTEGER.test(source) && !Number.isSafeInteger(value) ? BigInt(source) : value;
    });
  }

  /**
   * Check if a JSONPath query is a singular query of RFC 9535, which selects at most one value within any JSON value:
   * each of its segments selects one member by name or one element by index, as in `$.name` or `$.tags[0]`, unlike
   * `$.tags[*]`.
   * @param jsonPath The JSONPath query.
   * @return If it is singular; false for an invalid query, which is only rejected where it is evaluated.
   */
  public static isSingularQuery(jsonPath: string): boolean {
    const root = parse(jsonPath, { hideExceptions: true });
    let segment = root?.next;
    while (segment) {
      const { type, value: selector } = segment.value;
      if ((type !== 'dot' && type !== 'bracketMember') || selector.type === 'wildcard') {
        return false;
      }
      segment = segment.next;
    }
    return root !== null;
  }

  /**
   * Create the evaluator of a JSONPath query, rejecting an invalid query.
   * @param jsonPath The JSONPath query, as defined by RFC 9535.
   * @param role Whether the query is the iterator or a reference, to name it in the error message.
   * @return A function that gives the values that the query selects in a JSON value.
   * @throws Error for an invalid query.
   */
  public static createEvaluator(jsonPath: string, role: 'iterator' | 'reference'): JsonPathEvaluator {
    try {
      parse(jsonPath);
    } catch (error: unknown) {
      throw new Error(`Invalid JSONPath ${role} "${jsonPath}": ${(<Error> error).message}`, { cause: error });
    }
    return json => <unknown[]> query(json, jsonPath, { returnArray: true });
  }

  /**
   * Evaluate the references on a record.
   * @param record The JSON value of a record.
   * @param referenceEvaluators The references, each with the evaluator of its JSONPath query.
   * @param dataFactory The factory to create literals with.
   * @return The referenced values of the record.
   */
  public static getReferencedValues(
    record: unknown,
    referenceEvaluators: [reference: string, evaluator: JsonPathEvaluator][],
    dataFactory: ComunicaDataFactory,
  ): MappingReferencedValues {
    const referencedValues: MappingReferencedValues = {};
    for (const [ reference, evaluator ] of referenceEvaluators) {
      const literals: RDF.Literal[] = [];
      for (const value of evaluator(record)) {
        const literal = MappingSourceResolverJsonPath.toLiteral(value, dataFactory);
        if (literal) {
          literals.push(literal);
        }
      }
      if (literals.length > 0) {
        referencedValues[reference] = literals;
      }
    }
    return referencedValues;
  }

  /**
   * Convert a JSON value to a literal with its natural datatype, one of {@link NATURAL_DATATYPES}.
   * @param value A JSON value, in which an integer that does not fit a number is a bigint.
   * @param dataFactory The factory to create literals with.
   * @return The literal, or undefined for null.
   * @throws Error for an object or array, which a reference must not select.
   */
  public static toLiteral(value: unknown, dataFactory: ComunicaDataFactory): RDF.Literal | undefined {
    switch (typeof value) {
      case 'string':
        return dataFactory.literal(value, dataFactory.namedNode(XSD_STRING));
      case 'boolean':
        return dataFactory.literal(String(value), dataFactory.namedNode(XSD_BOOLEAN));
      case 'bigint':
        return dataFactory.literal(String(value), dataFactory.namedNode(XSD_INTEGER));
      case 'number':
        if (Number.isInteger(value)) {
          // Large integers are printed in full, as an exponent is not allowed in an xsd:integer
          const integer = Number.isSafeInteger(value) ? String(value) : BigInt(value).toString();
          return dataFactory.literal(integer, dataFactory.namedNode(XSD_INTEGER));
        }
        // A number that does not fit a double, such as 1e999, is parsed as Infinity
        return dataFactory.literal(
          value.toExponential().replace('e+', 'E').replace('e', 'E').replace('Infinity', 'INF'),
          dataFactory.namedNode(XSD_DOUBLE),
        );
      default:
        if (value !== null) {
          throw new Error(`A reference selected a JSON object or array instead of a value: ${JSON.stringify(value)}`);
        }
        return undefined;
    }
  }
}
