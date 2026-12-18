import { Algebra, algebraUtils, isKnownOperation, isKnownSubType } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';
import { DF } from './cpVars/rdfDatatypes';
import { termIsStaticTerm } from './cpVars/typeGuards';
import {
  FUNCTION_MAPPING_TO_IRI,
  FUNCTION_MAPPING_TO_LANGSTR,
  FUNCTION_MAPPING_TO_LITERAL,
} from './MappingFunctionNames';
import { getStringValue, toLanguageTag } from './TermGenerators';
import type { Word } from './WordEquations';
import { wordsMayBeEqual } from './WordEquations';

/**
 * Terms of one kind whose string values are words, such as the IRIs of a template or the literals of a reference.
 */
export interface WordTerms {
  /** A term of the kind with the empty string as value: an IRI, or a literal of a datatype or language. */
  termKind: RDF.NamedNode | RDF.Literal;
  /** Words of which the string value of every term is one. */
  words: Word[];
}

/**
 * What a variable or an expression is known to be bound to: IRIs or literals of some words, or one constant term of
 * another term type.
 */
export type KnownBinding = WordTerms | { term: RDF.Term };

/**
 * The term kind of IRIs.
 */
const IRI_KIND = DF.namedNode('');

/**
 * Get what a term is known to be.
 * @param term A term.
 * @return The word of an IRI or literal, the term itself if it is another term without variables, or else undefined.
 */
export function getKnownBindingOfTerm(term: RDF.Term): KnownBinding | undefined {
  if (!termIsStaticTerm(term)) {
    return undefined;
  }
  return term.termType === 'NamedNode' || term.termType === 'Literal' ?
      { termKind: withStringValue(term, ''), words: [[ term.value ]]} :
      { term };
}

/**
 * Get what an expression is known to give: the term without variables that it is, or the terms of a call of `to-iri`,
 * or of `to-literal` or `to-langstr` with a constant datatype or language tag.
 * @param expression An expression.
 * @return What it gives, or undefined if nothing is known.
 */
export function getKnownBinding(expression: Algebra.Expression): KnownBinding | undefined {
  if (isKnownSubType(expression, Algebra.ExpressionTypes.TERM)) {
    return getKnownBindingOfTerm(expression.term);
  }
  if (!isKnownSubType(expression, Algebra.ExpressionTypes.NAMED)) {
    return undefined;
  }
  // ASSUMPTION: each part that is no constant is a variable of its own, also where two parts reference the same value,
  // and the encoding of a referenced value is ignored. Both only add words that the call may give, which keeps an
  // answer of wordsMayBeEqual that they are never equal sound.
  const [ first, ...others ] = expression.args.map(argument =>
    isKnownSubType(argument, Algebra.ExpressionTypes.TERM) ? getStringValue(argument.term) : undefined);
  switch (expression.name.value) {
    case FUNCTION_MAPPING_TO_IRI: {
      // It gives its value, or its base IRI followed by its value if that is no absolute IRI by itself
      const [ , ...parts ] = others;
      return { termKind: IRI_KIND, words: [ parts, [ first, ...parts ]]};
    }
    case FUNCTION_MAPPING_TO_LITERAL:
      return first === undefined ? undefined : { termKind: DF.literal('', DF.namedNode(first)), words: [ others ]};
    case FUNCTION_MAPPING_TO_LANGSTR:
      return first === undefined ? undefined : getLangStringBinding(first, others);
    default:
      return undefined;
  }
}

/**
 * Get what a call of `to-langstr` gives.
 * @param language Its language tag.
 * @param word The word of its parts.
 * @return Its literals, or undefined for a tag that is not well-formed, which fails the query.
 */
function getLangStringBinding(language: string, word: Word): KnownBinding | undefined {
  try {
    return { termKind: DF.literal('', toLanguageTag(language)), words: [ word ]};
  } catch {
    return undefined;
  }
}

/**
 * Get what a value is known to be that is one of some values: the term they all are, or else all of their words.
 * @param knownBindings What each of the values is known to be, if anything.
 * @return What the value is known to be, or undefined if nothing is known.
 */
export function unionKnownBindings(knownBindings: (KnownBinding | undefined)[]): KnownBinding | undefined {
  const [ first, ...others ] = knownBindings;
  if (!first) {
    return undefined;
  }
  if ('term' in first) {
    return others.every(other => other && 'term' in other && other.term.equals(first.term)) ? first : undefined;
  }
  if (!others.every((other): other is WordTerms =>
    other !== undefined && 'termKind' in other && other.termKind.equals(first.termKind))) {
    return undefined;
  }
  const words = [ first, ...others ].flatMap(other => other.words);
  return { termKind: first.termKind, words: [ ...new Map(words.map(word => [ JSON.stringify(word), word ])).values() ]};
}

/**
 * Get the one term that a known binding is, the inverse of {@link getKnownBindingOfTerm}.
 * @param knownBinding What a value is known to be bound to, if anything.
 * @return The term, or undefined if the binding may be several terms.
 */
export function getTermOfKnownBinding(knownBinding: KnownBinding | undefined): RDF.Term | undefined {
  if (!knownBinding || 'term' in knownBinding) {
    return knownBinding?.term;
  }
  // A constant is a word without variables, which a union repeats for every value that is it
  const values = new Set(knownBinding.words.map(word => word.includes(undefined) ? undefined : word.join('')));
  const [ value ] = values;
  return values.size === 1 && value !== undefined ? withStringValue(knownBinding.termKind, value) : undefined;
}

/**
 * Get what an operation binds its variables to, as far as a naive walk over filters, projections, joins and BINDs
 * finds, the operations with which a lowered mapping binds the terms of its term maps.
 * @param operation An operation.
 * @return What it binds each of those variables to, if it binds them at all.
 */
export function getKnownBindings(operation: Algebra.Operation): Map<string, KnownBinding> {
  if (isKnownOperation(operation, Algebra.Types.FILTER)) {
    // A filter only drops solutions
    return getKnownBindings(operation.input);
  }
  if (isKnownOperation(operation, Algebra.Types.PROJECT)) {
    const projected = new Set(operation.variables.map(variable => variable.value));
    return new Map([ ...getKnownBindings(operation.input) ].filter(([ name ]) => projected.has(name)));
  }
  if (isKnownOperation(operation, Algebra.Types.EXTEND)) {
    // The variable of a BIND is not in scope of its input, so its input can not bind it otherwise
    const knownBindings = getKnownBindings(operation.input);
    const knownBinding = getKnownBinding(operation.expression);
    if (knownBinding) {
      knownBindings.set(operation.variable.value, knownBinding);
    }
    return knownBindings;
  }
  if (isKnownOperation(operation, Algebra.Types.JOIN)) {
    return getJoinKnownBindings(operation.input);
  }
  return new Map();
}

/**
 * Get what a join binds its variables to: a solution of the join takes the binding of each variable from an operand
 * that binds it, so a variable is only kept if every operand that mentions it binds it to something known.
 * @param operands The operands of the join.
 * @return For each variable that is kept, the union of what the operands bind it to.
 */
function getJoinKnownBindings(operands: Algebra.Operation[]): Map<string, KnownBinding> {
  const knownBindingsPerOperand = operands.map(getKnownBindings);
  const variablesPerOperand = operands.map(operand => algebraUtils.getVariableNames(operand));
  const knownBindings = new Map<string, KnownBinding>();
  for (const name of new Set(knownBindingsPerOperand.flatMap(operandBindings => [ ...operandBindings.keys() ]))) {
    const knownBinding = unionKnownBindings(knownBindingsPerOperand
      .filter((_, index) => variablesPerOperand[index].has(name))
      .map(operandBindings => operandBindings.get(name)));
    if (knownBinding) {
      knownBindings.set(name, knownBinding);
    }
  }
  return knownBindings;
}

/**
 * Check if two values may be the same term, by what they are known to be bound to.
 * @param left What one value is known to be bound to, if anything.
 * @param right What another value is known to be bound to, if anything.
 * @return False if both are known, and never the same term; true otherwise.
 */
export function knownBindingsMayBeEqual(left: KnownBinding | undefined, right: KnownBinding | undefined): boolean {
  if (!left || !right) {
    return true;
  }
  if ('term' in left || 'term' in right) {
    // A constant that is no IRI or literal is only the same as itself
    return 'term' in left && 'term' in right && left.term.equals(right.term);
  }
  // ASSUMPTION: the words over-approximate the string values (see getKnownBinding and wordsMayBeEqual), so only their
  // answer that two words are never equal is acted on.
  return left.termKind.equals(right.termKind) &&
    left.words.some(leftWord => right.words.some(rightWord => wordsMayBeEqual(leftWord, rightWord)));
}

/**
 * Get the term of the same kind as an IRI or literal with another string value.
 * @param term The IRI or literal.
 * @param value The string value.
 * @return The term with that value, and the datatype, language and direction of the literal.
 */
function withStringValue(term: RDF.NamedNode | RDF.Literal, value: string): RDF.NamedNode | RDF.Literal {
  if (term.termType === 'NamedNode') {
    return DF.namedNode(value);
  }
  return DF.literal(value, term.language ? { language: term.language, direction: term.direction } : term.datatype);
}
