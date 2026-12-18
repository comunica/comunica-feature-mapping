import type * as RDF from '@rdfjs/types';
import { RDF_LANG_STRING, WELL_FORMED_LANGUAGE_TAG } from '@traqula/algebra-rml-alpha';
import { Algebra } from '@traqula/algebra-transformations-1-2';
import { DF } from './cpVars/rdfDatatypes';
import { isWellTyped } from './LexicalSpace';
import {
  FUNCTION_MAPPING_TO_IRI,
  FUNCTION_MAPPING_TO_LANGSTR,
  FUNCTION_MAPPING_TO_LITERAL,
} from './MappingFunctionNames';
import type { IIriValueEncoding } from './ValueEncoding';
import { getIriValueEncoding, getValuesEncodedAs, toAbsoluteIri } from './ValueEncoding';

/**
 * A UTF-16 code unit of a character outside the Basic Multilingual Plane.
 */
const SURROGATE = /[\uD800-\uDFFF]/u;

/**
 * A part of the value of a term generator: fixed text, or a variable whose string value it inserts.
 */
export type GeneratedValuePart = string | RDF.Variable;

/**
 * A call of `to-iri`, `to-literal` or `to-langstr`, which generates a term from the concatenation of its parts.
 * Read loosely, a part may also be undefined: an expression that is no constant or variable.
 */
export type TermGenerator<Part extends GeneratedValuePart | undefined = GeneratedValuePart> = { parts: Part[] } & (
  { kind: 'iri'; baseIri: string; encoding: IIriValueEncoding } |
  { kind: 'literal'; datatype: string } |
  { kind: 'langString'; language: string }
);

/**
 * Check that `to-literal` can generate a literal of a datatype.
 * @param datatype The datatype IRI.
 * @throws Error for rdf:langString, which needs a language tag; it is not an expression error, so it fails the query.
 */
export function checkLiteralDatatype(datatype: string): void {
  if (datatype === RDF_LANG_STRING) {
    throw new Error(`The mapping generates the datatype <${datatype}>, which requires a language tag`);
  }
}

/**
 * Check that `to-literal` generates a well-typed literal, as RML-Core does not convert a value to its datatype.
 * @param value The lexical form.
 * @param datatype The datatype IRI.
 * @throws Error for an ill-typed literal, which fails the query.
 */
export function checkLiteralLexicalForm(value: string, datatype: string): void {
  if (!isWellTyped(value, datatype)) {
    throw new Error(`The mapping generates the ill-typed literal "${value}"^^<${datatype}>`);
  }
}

/**
 * Normalize the language tag that `to-langstr` generates.
 * @param language The language tag.
 * @return The lowercase tag.
 * @throws Error for a tag that is not well-formed, which fails the query.
 */
export function toLanguageTag(language: string): string {
  if (!WELL_FORMED_LANGUAGE_TAG.test(language)) {
    throw new Error(`The mapping generates the language tag '${language}', which is not well-formed`);
  }
  return language.toLowerCase();
}

/**
 * Read a call of `to-iri`, `to-literal` or `to-langstr` as a term generator.
 * @param expression An expression.
 * @return The term generator, or undefined for another expression, or for an argument that is no constant or variable.
 */
export function getTermGenerator(expression: Algebra.Expression): TermGenerator | undefined {
  const generator = readTermGenerator(expression);
  return generator && areParts(generator.parts) ? { ...generator, parts: generator.parts } : undefined;
}

/**
 * Read a call of `to-iri`, `to-literal` or `to-langstr` as a term generator whose parts may be any expression.
 * @param expression An expression.
 * @return The term generator with an undefined part for each other expression, or undefined for another expression or
 *   for a call whose arguments before its parts are no known constants.
 */
export function readTermGenerator(
  expression: Algebra.Expression,
): TermGenerator<GeneratedValuePart | undefined> | undefined {
  if (expression.subType !== Algebra.ExpressionTypes.NAMED) {
    return undefined;
  }
  switch (expression.name.value) {
    case FUNCTION_MAPPING_TO_IRI: {
      const [ baseIri, encodingName, ...parts ] = readArguments(expression);
      const encoding = typeof encodingName === 'string' ? getIriValueEncoding(encodingName) : undefined;
      return typeof baseIri === 'string' && encoding ? { kind: 'iri', baseIri, encoding, parts } : undefined;
    }
    case FUNCTION_MAPPING_TO_LITERAL: {
      const [ datatype, ...parts ] = readArguments(expression);
      return typeof datatype === 'string' ? { kind: 'literal', datatype, parts } : undefined;
    }
    case FUNCTION_MAPPING_TO_LANGSTR: {
      const [ language, ...parts ] = readArguments(expression);
      return typeof language === 'string' ? { kind: 'langString', language, parts } : undefined;
    }
    default:
      return undefined;
  }
}

/**
 * Get a term of the kind that a term generator generates, with the empty string as value.
 * @param generator The term generator.
 * @return An IRI, or a literal of its datatype or language, or undefined where the function fails the query whatever
 *   the value.
 */
export function getGeneratedTermKind(generator: TermGenerator<GeneratedValuePart | undefined>):
  RDF.NamedNode | RDF.Literal | undefined {
  try {
    switch (generator.kind) {
      case 'iri':
        return DF.namedNode('');
      case 'literal':
        checkLiteralDatatype(generator.datatype);
        return DF.literal('', DF.namedNode(generator.datatype));
      case 'langString':
        return DF.literal('', toLanguageTag(generator.language));
    }
  } catch {
    // The function fails the query on every value
  }
}

/**
 * Generate the term of a value, as the function of a term generator does.
 * @param generator The term generator.
 * @param value The concatenation of its parts.
 * @return The term, or undefined where the function fails the query.
 */
export function generateTerm(generator: TermGenerator, value: string): RDF.Term | undefined {
  try {
    switch (generator.kind) {
      case 'iri':
        return DF.namedNode(toAbsoluteIri(value, generator.baseIri, generator.encoding.checkAs));
      case 'literal':
        checkLiteralDatatype(generator.datatype);
        checkLiteralLexicalForm(value, generator.datatype);
        return DF.literal(value, DF.namedNode(generator.datatype));
      case 'langString':
        return DF.literal(value, toLanguageTag(generator.language));
    }
  } catch {
    // The function fails the query on the value
  }
}

/**
 * Solve the string values that the variables of a term generator must have for it to generate a term.
 * Where it would fail the query, it is taken to generate no term, as an unread BIND is dropped although it may fail.
 * @param generator The term generator.
 * @param term A term without variables.
 * @return The string value of each variable of each solution, up to two, as two show that the term does not determine
 *   them.
 */
export function solveStringValuesGeneratingTerm(
  generator: TermGenerator,
  term: RDF.Term,
): ReadonlyMap<string, string>[] {
  const solutions: Map<string, string>[] = [];
  for (const value of getValuesGenerating(generator, term)) {
    if (generateTerm(generator, value)?.equals(term)) {
      solveStringValues(generator, value, solutions);
    }
  }
  return solutions;
}

/**
 * Get the string value that the functions and STR read of a term.
 * @param term A term.
 * @return The value of an IRI, or the lexical form of a literal, else undefined.
 */
export function getStringValue(term: RDF.Term): string | undefined {
  return term.termType === 'NamedNode' || term.termType === 'Literal' ? term.value : undefined;
}

/**
 * Get the term that a term generator of fixed text only generates.
 * @param expression An expression.
 * @return The term, or undefined for another expression, or where the function fails the query.
 */
export function getConstantGeneratedTerm(expression: Algebra.Expression): RDF.Term | undefined {
  const generator = getTermGenerator(expression);
  return generator?.parts.every(part => typeof part === 'string') ?
    generateTerm(generator, generator.parts.join('')) :
    undefined;
}

/**
 * Get the text that a call of `to-iri` inserts for a term in place of a variable part, which it encodes.
 * @param call The call.
 * @param term The term.
 * @return The encoded string value, or undefined for a term without one, or a call without a known encoding.
 */
export function getToIriPartText(call: Algebra.NamedExpression, term: RDF.Term): string | undefined {
  const encodingName = call.args.length > 1 ? readArgument(call.args[1]) : undefined;
  const encoding = typeof encodingName === 'string' ? getIriValueEncoding(encodingName) : undefined;
  const stringValue = getStringValue(term);
  if (!encoding || stringValue === undefined) {
    return undefined;
  }
  return encoding.encode ? encoding.encode(stringValue) : stringValue;
}

/**
 * Read the arguments of a call, see {@link readArgument}.
 * @param call The call.
 * @return The arguments.
 */
function readArguments(call: Algebra.NamedExpression): (GeneratedValuePart | undefined)[] {
  return call.args.map(readArgument);
}

/**
 * Read an argument of a call: a constant as its string value, and a variable as itself.
 * @param argument The argument.
 * @return The argument, or undefined for any other expression, or a constant without a known string value.
 */
function readArgument(argument: Algebra.Expression): GeneratedValuePart | undefined {
  if (argument.subType !== Algebra.ExpressionTypes.TERM) {
    return undefined;
  }
  return argument.term.termType === 'Variable' ? argument.term : getStringValue(argument.term);
}

/**
 * Check if arguments are all parts of a term generator.
 * @param parts The arguments.
 * @return If none is undefined.
 */
function areParts(parts: (GeneratedValuePart | undefined)[]): parts is GeneratedValuePart[] {
  return parts.every(part => part !== undefined);
}

/**
 * Get the values that may generate a term, which {@link generateTerm} confirms.
 * @param generator The term generator.
 * @param term The term.
 * @return The values.
 */
function getValuesGenerating(generator: TermGenerator, term: RDF.Term): string[] {
  if (generator.kind !== 'iri') {
    return term.termType === 'Literal' ? [ term.value ] : [];
  }
  if (term.termType !== 'NamedNode') {
    return [];
  }
  // The value is the IRI itself, or what follows the base IRI that was prepended to it
  const { baseIri } = generator;
  return baseIri && term.value.startsWith(baseIri) ? [ term.value, term.value.slice(baseIri.length) ] : [ term.value ];
}

/**
 * Add the string values of the variables of a term generator whose parts concatenate to a value, until there are two
 * solutions.
 * @param generator The term generator.
 * @param value The concatenation of its parts.
 * @param solutions The solutions to add to.
 */
function solveStringValues(generator: TermGenerator, value: string, solutions: Map<string, string>[]): void {
  const { parts } = generator;
  const encode = generator.kind === 'iri' ? generator.encoding.encode : undefined;
  // The latest position each part can start at, for the fixed text after it to fit, which bounds the search
  const latestStarts: number[] = [];
  latestStarts[parts.length] = value.length;
  for (let index = parts.length - 1; index >= 0; index--) {
    const part = parts[index];
    latestStarts[index] = typeof part === 'string' ?
      lastIndexEndingBy(value, part, latestStarts[index + 1]) :
      latestStarts[index + 1];
  }

  // The parts from an index on solve the rest of a value regardless of what came before, if they share no variable
  const variableNames = parts.map(part => typeof part === 'string' ? undefined : part.value);
  const solvesIndependently = variableNames.map((_, index) => variableNames.slice(index)
    .every(name => name === undefined || !variableNames.slice(0, index).includes(name)));
  // The positions at which such parts were found to solve nothing, so that the search is not exponential
  const unsolvableStates = new Set<number>();

  const solveFrom = (partIndex: number, position: number, stringValues: Map<string, string>): void => {
    const state = partIndex * (value.length + 1) + position;
    if (position > latestStarts[partIndex] || unsolvableStates.has(state)) {
      return;
    }
    const solutionCount = solutions.length;
    solvePart(partIndex, position, stringValues);
    if (solutions.length === solutionCount && solvesIndependently[partIndex]) {
      unsolvableStates.add(state);
    }
  };
  const solvePart = (partIndex: number, position: number, stringValues: Map<string, string>): void => {
    const part = parts[partIndex];
    if (part === undefined) {
      if (position === value.length) {
        solutions.push(stringValues);
      }
    } else if (typeof part === 'string') {
      solveFixedText(partIndex, position, stringValues, part);
    } else {
      const knownStringValue = stringValues.get(part.value);
      if (knownStringValue === undefined) {
        solveVariable(partIndex, position, stringValues, part.value);
      } else {
        // A variable that has a string value already is fixed text
        solveFixedText(partIndex, position, stringValues, encode ? encode(knownStringValue) : knownStringValue);
      }
    }
  };
  const solveFixedText = (
    partIndex: number,
    position: number,
    stringValues: Map<string, string>,
    fixedText: string,
  ): void => {
    if (value.startsWith(fixedText, position)) {
      solveFrom(partIndex + 1, position + fixedText.length, stringValues);
    }
  };
  const solveVariable = (
    partIndex: number,
    position: number,
    stringValues: Map<string, string>,
    variableName: string,
  ): void => {
    const nextPart = parts[partIndex + 1];
    for (let end = nextPart === undefined ? value.length : position; end <= latestStarts[partIndex + 1]; end++) {
      // A character that the encoding never inserts as is ends the values this one can have
      if (end > position && encode && isNeverInserted(value[end - 1], encode)) {
        return;
      }
      if (typeof nextPart === 'string' && !value.startsWith(nextPart, end)) {
        continue;
      }
      for (const stringValue of getValuesEncodedAs(value.slice(position, end), encode)) {
        solveFrom(partIndex + 1, end, new Map(stringValues).set(variableName, stringValue));
        if (solutions.length > 1) {
          return;
        }
      }
    }
  };
  solveFrom(0, 0, new Map());
}

/**
 * Get the last position of a text within a value that ends at or before a position.
 * @param value The value.
 * @param text The text.
 * @param end The position the text must end at or before, or -1 for none.
 * @return The position, or -1 if there is none.
 */
function lastIndexEndingBy(value: string, text: string, end: number): number {
  return end < text.length ? -1 : value.lastIndexOf(text, end - text.length);
}

/**
 * Check if an encoding never inserts a character as is, unlike the percent sign that starts an encoded character.
 * @param character A UTF-16 code unit.
 * @param encode The encoding.
 * @return If it is no percent sign or surrogate, and the encoding changes it.
 */
function isNeverInserted(character: string, encode: (value: string) => string): boolean {
  return character !== '%' && !SURROGATE.test(character) && encode(character) !== character;
}
