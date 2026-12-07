import type {
  IActionResolveMappingSource,
  IActorResolveMappingSourceArgs,
  IActorResolveMappingSourceOutput,
  MappingReferencedValues,
} from '@comunica/bus-resolve-mapping-source';
import {
  ActorResolveMappingSource,
  RML_REFERENCE_FORMULATION_JSONPATH,
} from '@comunica/bus-resolve-mapping-source';
import { KeysInitQuery } from '@comunica/context-entries';
import type { ComunicaDataFactory } from '@comunica/types';
import type * as RDF from '@rdfjs/types';
import type { AsyncIterator } from 'asynciterator';
import { ArrayIterator } from 'asynciterator';
import { parse, query } from 'jsonpathly';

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
 * A comunica JSONPath Resolve Mapping Source Actor.
 * The iterator selects the records in a JSON document, and a reference selects values within a record,
 * both as RFC 9535 JSONPath queries.
 */
export class ActorResolveMappingSourceJsonPath extends ActorResolveMappingSource {
  public readonly referenceFormulation = RML_REFERENCE_FORMULATION_JSONPATH;

  public constructor(args: IActorResolveMappingSourceArgs) {
    super(args);
  }

  public async run(action: IActionResolveMappingSource): Promise<IActorResolveMappingSourceOutput> {
    const dataFactory: ComunicaDataFactory = action.context.getSafe(KeysInitQuery.dataFactory);
    // Invalid queries are rejected before the document is read
    const iteratorEvaluator = ActorResolveMappingSourceJsonPath.createEvaluator(action.iterator ?? '$', 'iterator');
    const referenceEvaluators = action.references.map<[string, JsonPathEvaluator]>(reference =>
      [ reference, ActorResolveMappingSourceJsonPath.createEvaluator(reference, 'reference') ]);

    // Read and parse the whole document, and select its records with the iterator
    // A character can be split over two chunks, so the decoder keeps incomplete characters. It also drops a BOM.
    const decoder = new TextDecoder();
    let document = '';
    for await (const chunk of action.data) {
      document += typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true });
    }
    document += decoder.decode();
    // String chunks bypass the decoder, so a BOM is removed here too
    const records = iteratorEvaluator(ActorResolveMappingSourceJsonPath.parseJson(document.replace(/^\uFEFF/u, '')));

    // Evaluate the references on each record, when the record is read from the stream
    const referencedValues: AsyncIterator<MappingReferencedValues> = new ArrayIterator(records, { autoStart: false })
      .transform({
        autoStart: false,
        transform(record, done, push) {
          try {
            push(ActorResolveMappingSourceJsonPath.getReferencedValues(record, referenceEvaluators, dataFactory));
          } catch (error: unknown) {
            referencedValues.destroy(<Error> error);
          }
          done();
        },
      });
    return { referencedValues, estimatedRecordCount: records.length };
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
   * A query of only member names, such as `$.address['street name']`, is evaluated without the library,
   * which parses the query again on every evaluation.
   * @param jsonPath The JSONPath query, as defined by RFC 9535.
   * @param role Whether the query is the iterator or a reference, to name it in the error message.
   * @return A function that gives the values that the query selects in a JSON value.
   * @throws Error for an invalid query.
   */
  public static createEvaluator(jsonPath: string, role: 'iterator' | 'reference'): JsonPathEvaluator {
    let memberNames: string[] | undefined;
    try {
      memberNames = ActorResolveMappingSourceJsonPath.getMemberNames(jsonPath);
    } catch (error: unknown) {
      throw new Error(`Invalid JSONPath ${role} "${jsonPath}": ${(<Error> error).message}`, { cause: error });
    }
    if (!memberNames) {
      return json => <unknown[]> query(json, jsonPath, { returnArray: true });
    }
    return (json) => {
      let value = json;
      for (const memberName of memberNames) {
        if (typeof value !== 'object' || value === null || Array.isArray(value) || !Object.hasOwn(value, memberName)) {
          return [];
        }
        value = (<Record<string, unknown>> value)[memberName];
      }
      return [ value ];
    };
  }

  /**
   * Get the member names that a JSONPath query selects one after another, such as `a` and `b` for `$.a['b']`.
   * @param jsonPath The JSONPath query.
   * @return The member names, or undefined if the query has another segment or selector.
   * @throws JSONPathSyntaxError for an invalid query.
   */
  public static getMemberNames(jsonPath: string): string[] | undefined {
    const memberNames: string[] = [];
    for (let subscript = parse(jsonPath)?.next; subscript; subscript = subscript.next) {
      const { type, value } = subscript.value;
      if ((type !== 'dot' && type !== 'bracketMember') ||
        (value.type !== 'identifier' && value.type !== 'stringLiteral')) {
        return undefined;
      }
      memberNames.push(value.value);
    }
    return memberNames;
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
        const literal = ActorResolveMappingSourceJsonPath.toLiteral(value, dataFactory);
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
