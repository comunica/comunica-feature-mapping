import type * as RDF from '@rdfjs/types';
import { RDF_LANG_STRING, WELL_FORMED_LANGUAGE_TAG } from '@traqula/algebra-rml-alpha';
import { Algebra } from '@traqula/algebra-transformations-1-2';
import { datatypeString, DF } from './cpVars/rdfDatatypes';
import type { TransformationContext } from './cpVars/transformContext';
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
 * A part of the value of a term generator that is neither fixed text nor a variable, such as a nested call.
 * The generator inserts its string value as is, without encoding it, and nothing is known of that string value.
 */
export interface IOpaqueValuePart {
  expression: Algebra.Expression;
}

/**
 * A part of the value of a term generator: fixed text, a variable whose string value it inserts, or an opaque part.
 */
export type GeneratedValuePart = string | RDF.Variable | IOpaqueValuePart;

/**
 * A varying part of the value of a term generator: a variable or an opaque part, whose text depends on a solution.
 */
export type VaryingValuePart = Exclude<GeneratedValuePart, string>;

/**
 * The string values of the parts of a term generator in one solution: of each variable by its name, and of each opaque
 * part by the part itself.
 */
export type PartStringValues = ReadonlyMap<string | IOpaqueValuePart, string>;

/**
 * A call of `to-iri`, `to-literal` or `to-langstr`, which generates a term from the concatenation of its parts.
 */
export type TermGenerator = { parts: GeneratedValuePart[] } & (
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
 * Its parts are fixed text, merged where adjacent, variables, and opaque parts for any other argument, such as a nested
 * call: `to-iri(base, "iri", "http://ex.org/", iri-safe(?a), "/", ?b)` has the parts `http://ex.org/`, an opaque part,
 * `/` and `?b`.
 * @param expression An expression.
 * @return The term generator, or undefined for another expression, or for a base IRI, encoding, datatype or language
 *   that is no constant.
 */
export function getTermGenerator(expression: Algebra.Expression): TermGenerator | undefined {
  if (expression.subType !== Algebra.ExpressionTypes.NAMED) {
    return undefined;
  }
  switch (expression.name.value) {
    case FUNCTION_MAPPING_TO_IRI: {
      const [ baseIri, encodingName ] = expression.args.slice(0, 2).map(readArgument);
      const encoding = typeof encodingName === 'string' ? getIriValueEncoding(encodingName) : undefined;
      return typeof baseIri === 'string' && encoding ?
          { kind: 'iri', baseIri, encoding, parts: readParts(expression, 2) } :
        undefined;
    }
    case FUNCTION_MAPPING_TO_LITERAL: {
      const datatype = readArgument(expression.args[0]);
      return typeof datatype === 'string' ?
          { kind: 'literal', datatype, parts: readParts(expression, 1) } :
        undefined;
    }
    case FUNCTION_MAPPING_TO_LANGSTR: {
      const language = readArgument(expression.args[0]);
      return typeof language === 'string' ?
          { kind: 'langString', language, parts: readParts(expression, 1) } :
        undefined;
    }
    default:
      return undefined;
  }
}

/**
 * Check if a part of a term generator is an opaque part.
 * @param part A part.
 * @return If it is neither fixed text nor a variable.
 */
export function isOpaqueValuePart(part: GeneratedValuePart): part is IOpaqueValuePart {
  return typeof part === 'object' && 'expression' in part;
}

/**
 * Get the varying parts of a term generator.
 * @param generator The term generator.
 * @return Its variables and opaque parts, in order.
 */
export function getVaryingParts(generator: TermGenerator): VaryingValuePart[] {
  return generator.parts.filter(part => typeof part !== 'string');
}

/**
 * Get the part whose string value a term generator gives, as `to-literal(xsd:string, ?x)` gives `STR(?x)`.
 * @param generator The term generator.
 * @return The only part of a generator of xsd:string literals, if that varies, else undefined.
 */
export function getStringValuePart(generator: TermGenerator): VaryingValuePart | undefined {
  const [ part ] = generator.parts;
  return generator.kind === 'literal' && generator.datatype === datatypeString.value &&
    generator.parts.length === 1 && typeof part !== 'string' ?
    part :
    undefined;
}

/**
 * Create the expression of the string value of a varying part of a term generator.
 * @param part The variable or opaque part.
 * @param isStringLiteral Checks if a variable is bound to an xsd:string literal only, whose string value is itself.
 * @param algebraFactory The factory to create the expression with.
 * @return `?x` for such a variable, and else the `STR` of the part.
 */
export function createStringValueExpression(
  part: VaryingValuePart,
  isStringLiteral: (variable: RDF.Variable) => boolean,
  algebraFactory: TransformationContext['AF'],
): Algebra.Expression {
  if (isOpaqueValuePart(part)) {
    return algebraFactory.createOperatorExpression('str', [ part.expression ]);
  }
  const variableExpression = algebraFactory.createTermExpression(part);
  return isStringLiteral(part) ?
    variableExpression :
    algebraFactory.createOperatorExpression('str', [ variableExpression ]);
}

/**
 * Get a term of the kind that a term generator generates, with the empty string as value.
 * @param generator The term generator.
 * @return An IRI, or a literal of its datatype or language, or undefined where the function fails the query whatever
 *   the value.
 */
export function getGeneratedTermKind(generator: TermGenerator): RDF.NamedNode | RDF.Literal | undefined {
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
 * Solve the string values that the variables and opaque parts of a term generator must have for it to generate a term.
 * Where it would fail the query, it is taken to generate no term, as an unread BIND is dropped although it may fail.
 * @param generator The term generator.
 * @param term A term without variables.
 * @return The string values of each solution, up to two, as two show that the term does not determine them.
 */
export function solveStringValuesGeneratingTerm(generator: TermGenerator, term: RDF.Term): PartStringValues[] {
  const solutions: PartStringValues[] = [];
  for (const value of getValuesGenerating(generator, term)) {
    if (generateTerm(generator, value)?.equals(term)) {
      solveStringValues(generator, value, solutions);
    }
  }
  return solutions;
}

/**
 * Get the texts that a term generator whose value splits in one way ({@link sameTermsHaveSamePartTexts}) inserts for
 * its varying parts to generate a term.
 * @param generator The term generator.
 * @param term A term without variables.
 * @return The text of each varying part, in order, or undefined if it does not generate the term.
 */
export function getPartTextsGeneratingTerm(generator: TermGenerator, term: RDF.Term): string[] | undefined {
  // Two solutions only differ in values that are encoded as the same text
  const [ stringValues ] = solveStringValuesGeneratingTerm(generator, term);
  return stringValues && getVaryingParts(generator).map((part) => {
    const stringValue = stringValues.get(getPartKey(part))!;
    return getPartEncoding(generator, part)?.(stringValue) ?? stringValue;
  });
}

/**
 * Generate the term that a term generator gives for some texts of its varying parts, the inverse of
 * {@link getPartTextsGeneratingTerm}.
 * @param generator The term generator.
 * @param partTexts The text of each varying part, in order.
 * @return The term, or undefined where the function fails the query.
 */
export function generateTermOfPartTexts(generator: TermGenerator, partTexts: string[]): RDF.Term | undefined {
  const remainingTexts = [ ...partTexts ];
  return generateTerm(
    generator,
    generator.parts.map(part => typeof part === 'string' ? part : remainingTexts.shift()!).join(''),
  );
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
  const encodingName = readArgument(call.args[1]);
  const encoding = typeof encodingName === 'string' ? getIriValueEncoding(encodingName) : undefined;
  const stringValue = getStringValue(term);
  if (!encoding || stringValue === undefined) {
    return undefined;
  }
  return encoding.encode ? encoding.encode(stringValue) : stringValue;
}

/**
 * Read an argument of a call: a constant as its string value, and a variable as itself.
 * @param argument The argument, if the call has it.
 * @return The argument, or undefined for any other expression, or a constant without a known string value.
 */
function readArgument(argument: Algebra.Expression | undefined): string | RDF.Variable | undefined {
  if (argument?.subType !== Algebra.ExpressionTypes.TERM) {
    return undefined;
  }
  return argument.term.termType === 'Variable' ? argument.term : getStringValue(argument.term);
}

/**
 * Read the arguments of a call from an index on as the parts of the value of a term generator.
 * @param call The call.
 * @param start The index of its first part.
 * @return The parts: an argument that {@link readArgument} reads as itself, else an opaque part, and adjacent fixed
 *   text merged, without empty fixed text.
 */
function readParts(call: Algebra.NamedExpression, start: number): GeneratedValuePart[] {
  const parts: GeneratedValuePart[] = [];
  for (const argument of call.args.slice(start)) {
    const part = readArgument(argument) ?? { expression: argument };
    const previous = parts.at(-1);
    if (typeof part === 'string' && typeof previous === 'string') {
      parts[parts.length - 1] = previous + part;
    } else if (part !== '') {
      parts.push(part);
    }
  }
  return parts;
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
 * Add the string values of the variables and opaque parts of a term generator whose parts concatenate to a value, until
 * there are two solutions.
 * @param generator The term generator.
 * @param value The concatenation of its parts.
 * @param solutions The solutions to add to.
 */
function solveStringValues(generator: TermGenerator, value: string, solutions: PartStringValues[]): void {
  const { parts } = generator;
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
  const variableNames = parts.map(part => typeof part === 'string' || isOpaqueValuePart(part) ? undefined : part.value);
  const solvesIndependently = variableNames.map((_, index) => variableNames.slice(index)
    .every(name => name === undefined || !variableNames.slice(0, index).includes(name)));
  // The positions at which such parts were found to solve nothing, so that the search is not exponential
  const unsolvableStates = new Set<number>();

  const solveFrom = (partIndex: number, position: number, stringValues: PartStringValues): void => {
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
  const solvePart = (partIndex: number, position: number, stringValues: PartStringValues): void => {
    const part = parts[partIndex];
    if (part === undefined) {
      if (position === value.length) {
        solutions.push(stringValues);
      }
    } else if (typeof part === 'string') {
      solveFixedText(partIndex, position, stringValues, part);
    } else {
      // A variable is known by its name, so that one that has a string value already is fixed text
      const partKey = getPartKey(part);
      const encode = getPartEncoding(generator, part);
      const knownStringValue = stringValues.get(partKey);
      if (knownStringValue === undefined) {
        solveVaryingPart(partIndex, position, stringValues, partKey, encode);
      } else {
        solveFixedText(partIndex, position, stringValues, encode ? encode(knownStringValue) : knownStringValue);
      }
    }
  };
  const solveFixedText = (
    partIndex: number,
    position: number,
    stringValues: PartStringValues,
    fixedText: string,
  ): void => {
    if (value.startsWith(fixedText, position)) {
      solveFrom(partIndex + 1, position + fixedText.length, stringValues);
    }
  };
  const solveVaryingPart = (
    partIndex: number,
    position: number,
    stringValues: PartStringValues,
    partKey: string | IOpaqueValuePart,
    encode: ((value: string) => string) | undefined,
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
        solveFrom(partIndex + 1, end, new Map(stringValues).set(partKey, stringValue));
        if (solutions.length > 1) {
          return;
        }
      }
    }
  };
  solveFrom(0, 0, new Map());
}

/**
 * Get the key that the string values of a solution hold a varying part by.
 * @param part The part.
 * @return The name of a variable, or an opaque part itself.
 */
function getPartKey(part: VaryingValuePart): string | IOpaqueValuePart {
  return isOpaqueValuePart(part) ? part : part.value;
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

/**
 * Check if two term generators give the same term only where their varying parts have the same texts, in order:
 * `stop {x}` and `stop {y}` do, but `{x}-{y}` and `{x}-{y}` do not, as `a-b-c` splits in two ways.
 * @param left A term generator.
 * @param right Another term generator.
 * @return If the same term implies the same text for each pair of varying parts.
 */
export function sameTermsHaveSamePartTexts(left: TermGenerator, right: TermGenerator): boolean {
  return haveSameConstants(left, right) && termDecidesValue(left) && left.parts.length === right.parts.length &&
    left.parts.every((_, index) => splitsAlike(left, right, index));
}

/**
 * Get the encoding that a term generator applies to a part: `to-iri` encodes its variables, and inserts the string
 * value of an opaque part as is.
 * @param generator The term generator.
 * @param part A varying part.
 * @return The encoding, if it encodes the part.
 */
export function getPartEncoding(
  generator: TermGenerator,
  part: VaryingValuePart,
): ((value: string) => string) | undefined {
  return generator.kind === 'iri' && !isOpaqueValuePart(part) ? generator.encoding.encode : undefined;
}

/**
 * Check if two term generators are of the same kind, with the same constants.
 * @param left A term generator.
 * @param right Another term generator.
 * @return If they have the same base IRI and encoding, datatype, or language.
 */
function haveSameConstants(left: TermGenerator, right: TermGenerator): boolean {
  switch (left.kind) {
    case 'iri':
      return right.kind === 'iri' && left.baseIri === right.baseIri && left.encoding === right.encoding;
    case 'literal':
      return right.kind === 'literal' && left.datatype === right.datatype;
    case 'langString':
      return right.kind === 'langString' && left.language === right.language;
  }
}

/**
 * Check if the term of a generator decides its value: a literal is its value, and an IRI is its value or its base IRI
 * followed by it, of which only one starts with the fixed text at its start, unless the base IRI followed by that text
 * starts with it too: `http://ex.org/stop/{id}` with base `http://ex.org/` decides its value, `stop/{id}` does not.
 * @param generator The term generator.
 * @return If the same term comes from the same value only.
 */
function termDecidesValue(generator: TermGenerator): boolean {
  if (generator.kind !== 'iri') {
    return true;
  }
  const fixedStart = typeof generator.parts[0] === 'string' ? generator.parts[0] : '';
  return !`${generator.baseIri}${fixedStart}`.startsWith(fixedStart);
}

/**
 * Check if the same value of two term generators splits alike at a part: the same fixed text in both, or two varying
 * parts that end at the same place, as the fixed text after them holds a character that neither inserts, or they are
 * the last varying parts, which end where the fixed text at the end of the value starts.
 * @param left A term generator.
 * @param right Another term generator, with as many parts.
 * @param index The index of the part.
 * @return If the parts at the index have the same text in the same value.
 */
function splitsAlike(left: TermGenerator, right: TermGenerator, index: number): boolean {
  const [ leftPart, rightPart ] = [ left.parts[index], right.parts[index] ];
  if (typeof leftPart === 'string' || typeof rightPart === 'string') {
    return leftPart === rightPart;
  }
  const separator = left.parts[index + 1];
  const isLastVaryingPart = left.parts.slice(index + 1).every(part => typeof part === 'string');
  return isLastVaryingPart || (typeof separator === 'string' && [ ...separator ].some(character =>
    neverInserts(left, leftPart, character) && neverInserts(right, rightPart, character)));
}

/**
 * Check if a term generator never inserts a character for a varying part.
 * @param generator The term generator.
 * @param part A varying part.
 * @param character A UTF-16 code unit.
 * @return True only for a variable that the generator encodes, of which the encoding never inserts the character.
 */
function neverInserts(generator: TermGenerator, part: VaryingValuePart, character: string): boolean {
  const encode = getPartEncoding(generator, part);
  return encode !== undefined && isNeverInserted(character, encode);
}
