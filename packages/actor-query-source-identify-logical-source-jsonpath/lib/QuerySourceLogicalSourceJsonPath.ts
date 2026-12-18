import type {
  IConditionalMappingSource,
  ILogicalSourceRecords,
  ILogicalSourceRecordsRequest,
  MappingReferencedValues,
} from '@comunica/actor-abstract-logical-source';
import { QuerySourceLogicalSource } from '@comunica/actor-abstract-logical-source';
import { KeysInitQuery } from '@comunica/context-entries';
import type { ComunicaDataFactory } from '@comunica/types';
import { DF, getStringValueCondition } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import type { AsyncIterator } from 'asynciterator';
import { ArrayIterator } from 'asynciterator';
import { parse, query, stringify } from 'jsonpathly';
import type { JsonPathFilter, JsonPathQuery, JsonValue } from './JsonPathFilters';
import {
  conjoinFilters,
  createEqualityFilter,
  endsWithWildcard,
  isSingularQuery,
  parseJsonPath,
  replaceLastWildcard,
} from './JsonPathFilters';

const XSD_BOOLEAN = 'http://www.w3.org/2001/XMLSchema#boolean';
const XSD_INTEGER = 'http://www.w3.org/2001/XMLSchema#integer';
const XSD_DOUBLE = 'http://www.w3.org/2001/XMLSchema#double';
// An integer of 16 or more digits, outside a fraction or exponent, may not fit a number
const LONG_INTEGER = /(?:^|[^\d+.Ee-])-?\d{16}/u;
const INTEGER = /^-?\d+$/u;

/**
 * Evaluates one JSONPath query on JSON values.
 */
export type JsonPathEvaluator = (json: unknown) => unknown[];

/**
 * A logical source of JSON data, where the iterator selects the records in a JSON document, and a reference selects
 * values within a record, both as RFC 9535 JSONPath queries.
 * It pushes conditions on the string value of a reference into filter selectors.
 */
export class QuerySourceLogicalSourceJsonPath extends QuerySourceLogicalSource {
  public async readRecords(
    { data, iterator, references, context }: ILogicalSourceRecordsRequest,
  ): Promise<ILogicalSourceRecords> {
    const dataFactory: ComunicaDataFactory = context.getSafe(KeysInitQuery.dataFactory);
    // Invalid queries are rejected before the document is read
    const iteratorEvaluator = QuerySourceLogicalSourceJsonPath.createEvaluator(iterator ?? '$', 'iterator');
    const referenceEvaluators = references.map<[string, JsonPathEvaluator]>(reference =>
      [ reference, QuerySourceLogicalSourceJsonPath.createEvaluator(reference, 'reference') ]);

    // Read and parse the whole document, and select its records with the iterator
    // A character can be split over two chunks, so the decoder keeps incomplete characters. It also drops a BOM.
    const decoder = new TextDecoder();
    let document = '';
    for await (const chunk of data) {
      document += typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true });
    }
    document += decoder.decode();
    // String chunks bypass the decoder, so a BOM is removed here too
    const records = iteratorEvaluator(QuerySourceLogicalSourceJsonPath.parseJson(document.replace(/^\uFEFF/u, '')));

    // Evaluate the references on each record, when the record is read from the stream
    const referencedValues: AsyncIterator<MappingReferencedValues> = new ArrayIterator(records, { autoStart: false })
      .transform({
        autoStart: false,
        transform(record, done, push) {
          try {
            push(QuerySourceLogicalSourceJsonPath.getReferencedValues(record, referenceEvaluators, dataFactory));
          } catch (error: unknown) {
            referencedValues.destroy(<Error> error);
          }
          done();
        },
      });
    return { referencedValues, recordCount: { type: 'exact', value: records.length }};
  }

  /**
   * Push each condition `sameTerm(STR(?v), "s")` into a filter selector: into the reference of ?v if it ends with a
   * wildcard, which filters its values, or else into an iterator that ends with a wildcard if the reference is singular
   * and records are not numbered, which filters the records.
   * @param conditional The SOURCE operation and the conditions on its bindings.
   * @return The SOURCE operation with the filter selectors, and the conditions it does not apply.
   */
  public override pushDownConditions(conditional: IConditionalMappingSource): IConditionalMappingSource {
    const { mappingSource, conditions } = conditional;
    // Filtering records changes their positions, which identify the records of a blank node map without expression
    const iteratorQuery = mappingSource.recordVariable ? undefined : parseJsonPath(mappingSource.iterator ?? '$');
    const canFilterRecords = iteratorQuery !== undefined && endsWithWildcard(iteratorQuery);
    const recordFilters: JsonPathFilter[] = [];
    const referenceFilters = new Map<number, { referenceQuery: JsonPathQuery; filters: JsonPathFilter[] }>();
    const residualConditions: IConditionalMappingSource['conditions'] = [];
    for (const condition of conditions) {
      const stringValueCondition = getStringValueCondition(condition);
      const index = mappingSource.references.findIndex(({ variable }) => variable.value === stringValueCondition?.name);
      const referenceQuery = index < 0 ? undefined : parseJsonPath(mappingSource.references[index].reference);
      const values = stringValueCondition &&
        QuerySourceLogicalSourceJsonPath.getJsonValuesWithStringValue(stringValueCondition.stringValue);
      if (!values || !referenceQuery) {
        residualConditions.push(condition);
        continue;
      }
      if (endsWithWildcard(referenceQuery)) {
        const pushed = referenceFilters.get(index) ?? { referenceQuery, filters: []};
        pushed.filters.push(createEqualityFilter(null, values));
        referenceFilters.set(index, pushed);
      } else if (canFilterRecords && isSingularQuery(referenceQuery)) {
        recordFilters.push(createEqualityFilter(referenceQuery.next, values));
      } else {
        residualConditions.push(condition);
      }
    }

    return {
      mappingSource: {
        ...mappingSource,
        iterator: recordFilters.length > 0 ?
          stringify(replaceLastWildcard(iteratorQuery!, conjoinFilters(recordFilters))) :
          mappingSource.iterator,
        references: mappingSource.references.map((reference, index) => {
          const pushed = referenceFilters.get(index);
          if (!pushed) {
            return reference;
          }
          const filter = conjoinFilters(pushed.filters);
          return { ...reference, reference: stringify(replaceLastWildcard(pushed.referenceQuery, filter)) };
        }),
      },
      conditions: residualConditions,
    };
  }

  /**
   * Get the JSON values whose literal has a given string value, such as `"2"` and `2` for `2`.
   * @param stringValue The string value.
   * @return The string, and the number or boolean with that string value, if any, or undefined for an integer that
   *   does not fit a number, as the data holds it as a bigint, which a filter selector can not compare.
   */
  public static getJsonValuesWithStringValue(stringValue: string): JsonValue[] | undefined {
    if (INTEGER.test(stringValue) && !Number.isSafeInteger(Number(stringValue))) {
      return undefined;
    }
    return [ stringValue, Number(stringValue), stringValue === 'true' ]
      .filter(value => (typeof value !== 'number' || Number.isFinite(value)) &&
        QuerySourceLogicalSourceJsonPath.toLiteral(value, DF)?.value === stringValue);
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
        const literal = QuerySourceLogicalSourceJsonPath.toLiteral(value, dataFactory);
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
   * Convert a JSON value to a literal with its natural datatype.
   * @param value A JSON value, in which an integer that does not fit a number is a bigint.
   * @param dataFactory The factory to create literals with.
   * @return The literal, or undefined for null.
   * @throws Error for an object or array, which a reference must not select.
   */
  public static toLiteral(value: unknown, dataFactory: ComunicaDataFactory): RDF.Literal | undefined {
    switch (typeof value) {
      case 'string':
        return dataFactory.literal(value);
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
