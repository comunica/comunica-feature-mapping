import type {
  IMappingReferenceFacts,
  IMappingSourceData,
  IMappingSourceRecordReader,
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
   * Declare of every JSONPath query the natural datatypes of JSON values, but not that it is single-valued, as it can
   * select several values, such as `$.tags[*]`; a singular query of RFC 9535, such as `$.name`, is not recognized yet.
   * @param _reference A JSONPath query.
   * @return The facts, a new object for each call.
   */
  public getReferenceFacts(_reference: string): IMappingReferenceFacts {
    return { naturalDatatypes: [ ...NATURAL_DATATYPES ]};
  }

  public async openRecords(
    { data, iterator, context }: Omit<IMappingSourceData, 'references'>,
  ): Promise<IMappingSourceRecordReader> {
    const dataFactory: ComunicaDataFactory = context.getSafe(KeysInitQuery.dataFactory);
    const iteratorEvaluator = MappingSourceResolverJsonPath.createEvaluator(iterator ?? '$', 'iterator');
    // The records are wrapped, as a record can be null, which an iterator can not give
    const records = (await MappingSourceResolverJsonPath.readRecords(data, iteratorEvaluator))
      .map(record => ({ record }));
    return {
      recordCount: { type: 'exact', value: records.length },
      start: () => new ArrayIterator<unknown>(records, { autoStart: false }),
      close: () => {
        // The data is read already
      },
      createEvaluator(references) {
        const evaluators = references.map<[string, JsonPathEvaluator]>(reference =>
          [ reference, MappingSourceResolverJsonPath.createEvaluator(reference, 'reference') ]);
        return {
          evaluate: record => MappingSourceResolverJsonPath
            .getReferencedValues((<{ record: unknown }> record).record, evaluators, dataFactory),
          finish: () => {
            // The queries are checked when they are created
          },
        };
      },
    };
  }

  public async resolveRecords(mappingSourceData: IMappingSourceData): Promise<IMappingSourceRecords> {
    const { data, iterator, references, context } = mappingSourceData;
    const dataFactory: ComunicaDataFactory = context.getSafe(KeysInitQuery.dataFactory);
    // Invalid queries are rejected before the document is read
    const iteratorEvaluator = MappingSourceResolverJsonPath.createEvaluator(iterator ?? '$', 'iterator');
    const referenceEvaluators = references.map<[string, JsonPathEvaluator]>(reference =>
      [ reference, MappingSourceResolverJsonPath.createEvaluator(reference, 'reference') ]);

    const records = await MappingSourceResolverJsonPath.readRecords(data, iteratorEvaluator);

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
   * Read and parse a whole JSON document, and select its records.
   * @param data The bytes or text of the document.
   * @param iteratorEvaluator The evaluator of the iterator.
   * @return The JSON values of the records.
   */
  public static async readRecords(
    data: NodeJS.ReadableStream,
    iteratorEvaluator: JsonPathEvaluator,
  ): Promise<unknown[]> {
    // A character can be split over two chunks, so the decoder keeps incomplete characters. It also drops a BOM.
    const decoder = new TextDecoder();
    let document = '';
    for await (const chunk of data) {
      document += typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true });
    }
    document += decoder.decode();
    // String chunks bypass the decoder, so a BOM is removed here too
    return iteratorEvaluator(MappingSourceResolverJsonPath.parseJson(document.replace(/^\uFEFF/u, '')));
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
        return dataFactory
          .literal(value.toExponential().replace('e+', 'E').replace('e', 'E'), dataFactory.namedNode(XSD_DOUBLE));
      default:
        if (value !== null) {
          throw new Error(`A reference selected a JSON object or array instead of a value: ${JSON.stringify(value)}`);
        }
        return undefined;
    }
  }
}
