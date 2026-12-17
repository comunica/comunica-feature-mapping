import type * as RDF from '@rdfjs/types';
import { RDF_LANG_STRING, WELL_FORMED_LANGUAGE_TAG } from '@traqula/algebra-rml-alpha';
import type { AlgebraFactory } from '@traqula/algebra-transformations-1-2';
import { Algebra } from '@traqula/algebra-transformations-1-2';
import { DF } from './cpVars/rdfDatatypes';
import { isWellTyped } from './LexicalSpace';
import {
  FUNCTION_MAPPING_IRI_SAFE,
  FUNCTION_MAPPING_TO_IRI,
  FUNCTION_MAPPING_TO_LANGSTR,
  FUNCTION_MAPPING_TO_LITERAL,
} from './MappingFunctionNames';
import type { IIriValueEncoding } from './ValueEncoding';
import { encodeForIri, getIriValueEncoding, getValuesEncodedAs, toAbsoluteIri } from './ValueEncoding';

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
 * A part of the value of a term generator that is no fixed text, whose text depends on a solution.
 */
export type VaryingValuePart = Exclude<GeneratedValuePart, string>;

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
 * An opaque part may hold any text, which a solution does not give: each way to fill the opaque parts is a solution of
 * its own, so that one solution also determines them, but does not say what they must be.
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
 * Add the string values of the variables of a term generator whose parts concatenate to a value, until there are two
 * solutions.
 * @param generator The term generator.
 * @param value The concatenation of its parts.
 * @param solutions The solutions to add to.
 */
function solveStringValues(generator: TermGenerator, value: string, solutions: Map<string, string>[]): void {
  const { parts } = generator;
  const encode = getPartEncoding(generator);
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
    } else if (isOpaqueValuePart(part)) {
      // Its text is inserted as is, and may be anything
      solveText(partIndex, position, undefined, (_, end) => solveFrom(partIndex + 1, end, stringValues));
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
  const solveText = (
    partIndex: number,
    position: number,
    textEncode: ((value: string) => string) | undefined,
    solveRest: (text: string, end: number) => void,
  ): void => {
    const nextPart = parts[partIndex + 1];
    for (let end = nextPart === undefined ? value.length : position; end <= latestStarts[partIndex + 1]; end++) {
      // A character that the encoding never inserts as is ends the texts this part can have
      if (end > position && textEncode && isNeverInserted(value[end - 1], textEncode)) {
        return;
      }
      if (typeof nextPart === 'string' && !value.startsWith(nextPart, end)) {
        continue;
      }
      solveRest(value.slice(position, end), end);
      if (solutions.length > 1) {
        return;
      }
    }
  };
  const solveVariable = (
    partIndex: number,
    position: number,
    stringValues: Map<string, string>,
    variableName: string,
  ): void => {
    solveText(partIndex, position, encode, (text, end) => {
      for (const stringValue of getValuesEncodedAs(text, encode)) {
        solveFrom(partIndex + 1, end, new Map(stringValues).set(variableName, stringValue));
        if (solutions.length > 1) {
          return;
        }
      }
    });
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

/**
 * Pair the parts of two term generators that give the same term only where each pair of parts has the same text:
 * generators of the same kind and constants, with the same fixed text between their other parts, whose value splits
 * into those parts in one way only. `to-literal(xsd:string, "stop ", ?x)` and `to-literal(xsd:string, "stop ", ?y)`
 * give the same literal only where ?x and ?y have the same string value. The value of `?x · "-" · ?y` does not split in
 * one way, as `a-b-c` is `a` and `b-c`, or `a-b` and `c`.
 * @param left A term generator.
 * @param right Another term generator.
 * @return The pairs of the parts that are no fixed text, in order, or undefined if the same term does not imply that
 *   each pair has the same text.
 */
export function pairPartsOfSameTerms(
  left: TermGenerator,
  right: TermGenerator,
): [left: VaryingValuePart, right: VaryingValuePart][] | undefined {
  if (!haveSameConstants(left, right) || !valueDecidesTerm(left)) {
    return undefined;
  }
  const partPairs = pairPartsOfEqualSkeletons(left, right);
  return partPairs && splitsInOneWay(left, right) ? partPairs : undefined;
}

/**
 * Create the expression of the text that a term generator inserts for a part that is no fixed text: the string value
 * of the part, which the iri encoding of `to-iri` encodes as `iri-safe` does.
 * @param generator The term generator.
 * @param part One of its parts.
 * @param algebraFactory The factory to create the expression with.
 * @return The expression, or undefined for a variable that the uri encoding encodes, which `ENCODE_FOR_URI` does not
 *   exactly: it raises an error on a lone surrogate, which the encoding replaces.
 */
export function createPartTextExpression(
  generator: TermGenerator,
  part: VaryingValuePart,
  algebraFactory: AlgebraFactory,
): Algebra.Expression | undefined {
  const createString = (expression: Algebra.Expression): Algebra.Expression =>
    algebraFactory.createOperatorExpression('str', [ expression ]);
  if (isOpaqueValuePart(part)) {
    return createString(part.expression);
  }
  const variable = algebraFactory.createTermExpression(part);
  const encode = getPartEncoding(generator);
  if (!encode) {
    return createString(variable);
  }
  return encode === encodeForIri ?
    algebraFactory.createNamedExpression(DF.namedNode(FUNCTION_MAPPING_IRI_SAFE), [ variable ]) :
    undefined;
}

/**
 * Get the encoding that a term generator applies to its variables.
 * @param generator The term generator.
 * @return The encoding, if it encodes.
 */
function getPartEncoding(generator: TermGenerator): ((value: string) => string) | undefined {
  return generator.kind === 'iri' ? generator.encoding.encode : undefined;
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
 * Check if the term of a generator determines its value. A literal is its value. An IRI is its value, or its base IRI
 * followed by its value, so that the same IRI comes from two values where one of them is the base IRI followed by the
 * other. Both values start with the fixed start of the generator, so that only happens where the base IRI followed by
 * that fixed start also starts with it: never for `http://ex.org/stop/{id}` or `stop/{id}` with base `http://ex.org/`.
 * @param generator The term generator.
 * @return If the same term comes from the same value only.
 */
function valueDecidesTerm(generator: TermGenerator): boolean {
  if (generator.kind !== 'iri') {
    return true;
  }
  const fixedStart = typeof generator.parts[0] === 'string' ? generator.parts[0] : '';
  return !`${generator.baseIri}${fixedStart}`.startsWith(fixedStart);
}

/**
 * Pair the parts of two term generators with the same skeleton: the same fixed text, between the same number of other
 * parts.
 * @param left A term generator.
 * @param right Another term generator.
 * @return The pairs of the parts that are no fixed text, in order, or undefined if the skeletons differ.
 */
function pairPartsOfEqualSkeletons(
  left: TermGenerator,
  right: TermGenerator,
): [VaryingValuePart, VaryingValuePart][] | undefined {
  if (left.parts.length !== right.parts.length) {
    return undefined;
  }
  const partPairs: [VaryingValuePart, VaryingValuePart][] = [];
  for (const [ index, leftPart ] of left.parts.entries()) {
    const rightPart = right.parts[index];
    if (typeof leftPart !== 'string' && typeof rightPart !== 'string') {
      partPairs.push([ leftPart, rightPart ]);
    } else if (leftPart !== rightPart) {
      return undefined;
    }
  }
  return partPairs;
}

/**
 * Check if the same value of two term generators with the same skeleton splits into their parts in one way only, so
 * that each pair of parts has the same text. Every part but the last that is no fixed text must be followed by fixed
 * text with a character that neither that part nor its counterpart inserts as is: the first such character after the
 * part then belongs to that fixed text in both, so that the part ends at the same place in both. The last such part
 * ends where the fixed end of the value starts.
 * @param left A term generator.
 * @param right Another term generator, with the same skeleton.
 * @return If the same value has the same text for each pair of parts.
 */
function splitsInOneWay(left: TermGenerator, right: TermGenerator): boolean {
  const lastVaryingIndex = left.parts.findLastIndex(part => typeof part !== 'string');
  return left.parts.every((leftPart, index) => {
    if (typeof leftPart === 'string' || index === lastVaryingIndex) {
      return true;
    }
    const rightPart = <VaryingValuePart> right.parts[index];
    const separator = left.parts[index + 1];
    return typeof separator === 'string' && [ ...separator ].some(character =>
      !mayInsert(left, leftPart, character) && !mayInsert(right, rightPart, character));
  });
}

/**
 * Check if a term generator may insert a character as is for a part.
 * @param generator The term generator.
 * @param part A part that is no fixed text.
 * @param character A UTF-16 code unit.
 * @return False only for a variable that the generator encodes, of which the encoding never inserts the character.
 */
function mayInsert(generator: TermGenerator, part: VaryingValuePart, character: string): boolean {
  const encode = getPartEncoding(generator);
  return isOpaqueValuePart(part) || !encode || !isNeverInserted(character, encode);
}
