import type { Algebra as AlgebraTypes } from '@comunica/utils-algebra';
import { Algebra, isKnownSubType } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';
import { RDF_LANG_STRING, WELL_FORMED_LANGUAGE_TAG } from '@traqula/algebra-rml-alpha';
import { DF } from './cpVars/rdfDatatypes';
import { isWellTyped } from './LexicalSpace';
import {
  FUNCTION_MAPPING_TO_IRI,
  FUNCTION_MAPPING_TO_LANGSTR,
  FUNCTION_MAPPING_TO_LITERAL,
} from './MappingFunctionNames';
import type { IriValueEncoding } from './ValueEncoding';
import { getValuesEncodedAs, IRI_VALUE_ENCODINGS, toAbsoluteIri } from './ValueEncoding';

/**
 * A part of the value of a term generator: fixed text, or a variable whose string value it inserts.
 */
export type GeneratedValuePart = string | RDF.Variable;

/**
 * A call of a mapping function that generates a term from the concatenation of its parts, such as a template.
 */
export interface ITermGenerator {
  /**
   * The parts of the value, in order.
   */
  parts: GeneratedValuePart[];
  /**
   * Encodes the string value of a variable part, if the function does.
   */
  encodeReferencedValue?: (value: string) => string;
  /**
   * Generate the term of a value, as the function does.
   * @param value The concatenation of the parts.
   * @return The term, or undefined where the function fails the query.
   */
  generateTerm: (value: string) => RDF.Term | undefined;
  /**
   * Get the values that may generate a term, which {@link generateTerm} confirms.
   * @param term A term.
   * @return The values.
   */
  getValuesGenerating: (term: RDF.Term) => string[];
}

/**
 * Read a call of `to-iri`, `to-literal` or `to-langstr` as a term generator.
 * @param expression An expression.
 * @return The term generator, or undefined for another expression, or a call with an argument that is no constant or
 *   variable part.
 */
export function getTermGenerator(expression: AlgebraTypes.Expression): ITermGenerator | undefined {
  if (!isKnownSubType(expression, Algebra.ExpressionTypes.NAMED)) {
    return undefined;
  }
  const values = expression.args.map(argument => isKnownSubType(argument, Algebra.ExpressionTypes.TERM) &&
    (argument.term.termType === 'Literal' || argument.term.termType === 'NamedNode') ?
    argument.term.value :
    undefined);
  const getParts = (start: number): GeneratedValuePart[] | undefined => {
    const parts = expression.args.slice(start).map((argument, index) => values[start + index] ??
      (isKnownSubType(argument, Algebra.ExpressionTypes.TERM) && argument.term.termType === 'Variable' ?
        argument.term :
        undefined));
    return parts.every(part => part !== undefined) ? parts : undefined;
  };
  switch (expression.name.value) {
    case FUNCTION_MAPPING_TO_IRI: {
      const [ baseIri, encodingName ] = values;
      const parts = getParts(2);
      // The encodings are an object, of which the inherited members are no encodings
      if (baseIri === undefined || encodingName === undefined || !Object.hasOwn(IRI_VALUE_ENCODINGS, encodingName) ||
        !parts) {
        return undefined;
      }
      const { encode, checkAs } = IRI_VALUE_ENCODINGS[<IriValueEncoding> encodingName];
      return {
        parts,
        encodeReferencedValue: encode,
        generateTerm(value) {
          try {
            return DF.namedNode(toAbsoluteIri(value, baseIri, checkAs));
          } catch {
            // The function fails the query on an invalid IRI
          }
        },
        // The value is the IRI itself, or what follows the base IRI that was prepended to it
        getValuesGenerating: ({ value }) => baseIri && value.startsWith(baseIri) ?
            [ value, value.slice(baseIri.length) ] :
            [ value ],
      };
    }
    case FUNCTION_MAPPING_TO_LITERAL: {
      const [ datatype ] = values;
      const parts = getParts(1);
      if (datatype === undefined || !parts) {
        return undefined;
      }
      return {
        parts,
        generateTerm: value => datatype !== RDF_LANG_STRING && isWellTyped(value, datatype) ?
          DF.literal(value, DF.namedNode(datatype)) :
          undefined,
        getValuesGenerating: ({ value }) => [ value ],
      };
    }
    case FUNCTION_MAPPING_TO_LANGSTR: {
      const [ language ] = values;
      const parts = getParts(1);
      if (language === undefined || !parts) {
        return undefined;
      }
      return {
        parts,
        generateTerm: value => WELL_FORMED_LANGUAGE_TAG.test(language) ?
          DF.literal(value, language.toLowerCase()) :
          undefined,
        getValuesGenerating: ({ value }) => [ value ],
      };
    }
    default:
      return undefined;
  }
}

/**
 * Get the string values that the variables of a term generator must have for it to generate a term.
 * Where it would fail the query, it is taken to generate no term, as an unread BIND is dropped although it may fail.
 * @param expression An expression.
 * @param term A term without variables.
 * @return The string value of each variable, false if no values generate the term, or undefined if the expression is
 *   no term generator, or several values generate the term.
 */
export function getStringValuesGeneratingTerm(
  expression: AlgebraTypes.Expression,
  term: RDF.Term,
): ReadonlyMap<string, string> | false | undefined {
  const generator = getTermGenerator(expression);
  if (!generator) {
    return undefined;
  }
  const solutions = generator.getValuesGenerating(term)
    .filter(value => generator.generateTerm(value)?.equals(term))
    .flatMap(value => solveStringValues(generator, value));
  if (solutions.length === 0) {
    return false;
  }
  return solutions.length === 1 ? solutions[0] : undefined;
}

/**
 * Solve the string values of the variable parts of a term generator from the value that they concatenate to.
 * @param generator The term generator.
 * @param value The concatenation of its parts.
 * @return The string value of each variable of each solution, up to two solutions.
 */
function solveStringValues(generator: ITermGenerator, value: string): Map<string, string>[] {
  const { parts, encodeReferencedValue } = generator;
  const solutions: Map<string, string>[] = [];
  const solveFrom = (partIndex: number, position: number, stringValues: Map<string, string>): void => {
    const part = parts[partIndex];
    if (part === undefined) {
      if (position === value.length) {
        solutions.push(stringValues);
      }
      return;
    }
    if (typeof part === 'string') {
      if (value.startsWith(part, position)) {
        solveFrom(partIndex + 1, position + part.length, stringValues);
      }
      return;
    }
    const nextPart = parts[partIndex + 1];
    for (let end = nextPart === undefined ? value.length : position; end <= value.length; end++) {
      // A variable ends where the fixed text that follows it starts
      if (typeof nextPart === 'string' && !value.startsWith(nextPart, end)) {
        continue;
      }
      const inserted = value.slice(position, end);
      const stringValuesOfPart = encodeReferencedValue ?
        getValuesEncodedAs(inserted, encodeReferencedValue) :
          [ inserted ];
      for (const stringValue of stringValuesOfPart) {
        const knownStringValue = stringValues.get(part.value);
        if (knownStringValue === undefined || knownStringValue === stringValue) {
          solveFrom(partIndex + 1, end, new Map(stringValues).set(part.value, stringValue));
        }
        // Two solutions are enough to know that the term does not determine the string values
        if (solutions.length > 1) {
          return;
        }
      }
    }
  };
  solveFrom(0, 0, new Map());
  return solutions;
}
