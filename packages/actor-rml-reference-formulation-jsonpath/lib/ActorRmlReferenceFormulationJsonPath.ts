import type {
  IActionRmlReferenceFormulation,
  IActorRmlReferenceFormulationArgs,
  IActorRmlReferenceFormulationOutput,
  RmlReferencedValues,
} from '@comunica/bus-rml-reference-formulation';
import {
  ActorRmlReferenceFormulation,
  RML_REFERENCE_FORMULATION_JSONPATH,
} from '@comunica/bus-rml-reference-formulation';
import { KeysInitQuery } from '@comunica/context-entries';
import type { ComunicaDataFactory } from '@comunica/types';
import type * as RDF from '@rdfjs/types';
import type { AsyncIterator } from 'asynciterator';
import { ArrayIterator } from 'asynciterator';
import { JSONPath } from 'jsonpath-plus';

const XSD_BOOLEAN = 'http://www.w3.org/2001/XMLSchema#boolean';
const XSD_INTEGER = 'http://www.w3.org/2001/XMLSchema#integer';
const XSD_DOUBLE = 'http://www.w3.org/2001/XMLSchema#double';
const MEMBER_NAME_PATH = /^(?:\$\.)?([A-Z_a-z]\w*)$/u;

/**
 * Evaluates one JSONPath expression on JSON values.
 */
export type JsonPathEvaluator = (json: unknown) => unknown[];

/**
 * A comunica JSONPath RML Reference Formulation Actor.
 * The iterator selects the records in a JSON document, and a reference selects values within a record.
 */
export class ActorRmlReferenceFormulationJsonPath extends ActorRmlReferenceFormulation {
  public readonly referenceFormulation = RML_REFERENCE_FORMULATION_JSONPATH;

  public constructor(args: IActorRmlReferenceFormulationArgs) {
    super(args);
  }

  public async run(action: IActionRmlReferenceFormulation): Promise<IActorRmlReferenceFormulationOutput> {
    const dataFactory: ComunicaDataFactory = action.context.getSafe(KeysInitQuery.dataFactory);
    // Read and parse the whole document, and select its records with the iterator
    // A character can be split over two chunks, so the decoder keeps incomplete characters. It also drops a BOM.
    const decoder = new TextDecoder();
    let document = '';
    for await (const chunk of action.data) {
      document += typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true });
    }
    document += decoder.decode();
    // String chunks bypass the decoder, so a BOM is removed here too
    const records: unknown[] = ActorRmlReferenceFormulationJsonPath
      .evaluate(action.iterator ?? '$', JSON.parse(document.replace(/^\uFEFF/u, '')));
    // The references are analyzed once, and not for every record
    const referenceEvaluators = action.references.map<[string, JsonPathEvaluator]>(reference =>
      [ reference, ActorRmlReferenceFormulationJsonPath.createEvaluator(reference) ]);

    // Evaluate the references on each record, when the record is read from the stream
    const referencedValues: AsyncIterator<RmlReferencedValues> = new ArrayIterator(records, { autoStart: false })
      .transform({
        autoStart: false,
        transform(record, done, push) {
          try {
            push(ActorRmlReferenceFormulationJsonPath.getReferencedValues(record, referenceEvaluators, dataFactory));
          } catch (error: unknown) {
            referencedValues.destroy(<Error> error);
          }
          done();
        },
      });
    return { referencedValues, estimatedRecordCount: records.length };
  }

  /**
   * Evaluate the references on a record.
   * @param record The JSON value of a record.
   * @param referenceEvaluators The references, each with the evaluator of its JSONPath expression.
   * @param dataFactory The factory to create literals with.
   * @return The referenced values of the record.
   */
  public static getReferencedValues(
    record: unknown,
    referenceEvaluators: [reference: string, evaluator: JsonPathEvaluator][],
    dataFactory: ComunicaDataFactory,
  ): RmlReferencedValues {
    const referencedValues: RmlReferencedValues = {};
    for (const [ reference, evaluator ] of referenceEvaluators) {
      const literals: RDF.Literal[] = [];
      for (const value of evaluator(record)) {
        const literal = ActorRmlReferenceFormulationJsonPath.toLiteral(value, dataFactory);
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
   * Create the evaluator of a JSONPath expression.
   * An expression that only names a member, such as `name` or `$.name`, is read from an object without the library.
   * @param path The JSONPath expression.
   * @return A function that gives the values that the expression selects in a JSON value.
   */
  public static createEvaluator(path: string): JsonPathEvaluator {
    const memberName = MEMBER_NAME_PATH.exec(path)?.[1];
    if (memberName === undefined) {
      return json => ActorRmlReferenceFormulationJsonPath.evaluate(path, json);
    }
    return (json) => {
      if (typeof json !== 'object' || json === null || Array.isArray(json)) {
        return ActorRmlReferenceFormulationJsonPath.evaluate(path, json);
      }
      return Object.hasOwn(json, memberName) ? [ (<Record<string, unknown>> json)[memberName] ] : [];
    };
  }

  /**
   * Evaluate a JSONPath expression, without the script expressions that could run arbitrary code.
   * @param path The JSONPath expression.
   * @param json The JSON value to evaluate the expression on.
   * @return The selected values.
   */
  public static evaluate(path: string, json: unknown): unknown[] {
    return JSONPath({ path, json: <any> json, eval: false });
  }

  /**
   * Convert a JSON value to a literal with its natural datatype.
   * @param value A JSON value.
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
          throw new Error(`An RML reference selected a JSON object or array instead of a value: ${JSON.stringify(value)}`);
        }
        return undefined;
    }
  }
}
