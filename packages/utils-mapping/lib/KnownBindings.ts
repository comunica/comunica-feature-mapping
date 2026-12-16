import type { Algebra as AlgebraTypes } from '@comunica/utils-algebra';
import { Algebra, isKnownSubType } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';
import { termIsStaticTerm } from './cpVars/typeGuards';
import { getConstantBindings, getIriWordBindings } from './Variables';
import type { Word } from './WordEquations';
import { getIriWords, getIriWordsOfTerm, wordsMayBeEqual } from './WordEquations';

/**
 * What a variable or an expression is known to be bound to: IRIs of some words, such as those of a template or the one
 * word of an IRI, or one constant term that is no IRI.
 */
export type KnownBinding = { iriWords: Word[] } | { term: RDF.Term };

/**
 * Get what a term is known to be.
 * @param term A term.
 * @return The word of an IRI, the term itself if it is another term without variables, or else undefined.
 */
export function getKnownBindingOfTerm(term: RDF.Term): KnownBinding | undefined {
  if (!termIsStaticTerm(term)) {
    return undefined;
  }
  const iriWords = getIriWordsOfTerm(term);
  return iriWords ? { iriWords } : { term };
}

/**
 * Get what an expression is known to give: the term without variables that it is, or the IRIs of a call of `to-iri`.
 * @param expression An expression.
 * @return What it gives, or undefined if nothing is known.
 */
export function getKnownBinding(expression: AlgebraTypes.Expression): KnownBinding | undefined {
  if (isKnownSubType(expression, Algebra.ExpressionTypes.TERM)) {
    return getKnownBindingOfTerm(expression.term);
  }
  const iriWords = getIriWords(expression);
  return iriWords && { iriWords };
}

/**
 * Get what an operation binds its variables to, as far as the walks of {@link getIriWordBindings} and
 * {@link getConstantBindings} find: the words of IRIs, including the one word of a constant IRI, or else a constant.
 * @param operation An operation.
 * @return What it binds each of those variables to.
 */
export function getKnownBindings(operation: AlgebraTypes.Operation): Map<string, KnownBinding> {
  const bindings = new Map<string, KnownBinding>();
  for (const [ name, iriWords ] of getIriWordBindings(operation)) {
    bindings.set(name, { iriWords });
  }
  for (const [ name, term ] of getConstantBindings(operation)) {
    if (term.termType !== 'NamedNode') {
      bindings.set(name, { term });
    }
  }
  return bindings;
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
    // A constant that is no IRI is only the same as itself
    return 'term' in left && 'term' in right && left.term.equals(right.term);
  }
  // ASSUMPTION: the words over-approximate the IRIs that a template gives, and every variable of a word is one of its
  // own (see getIriWords and wordsMayBeEqual), so only their answer that two words are never equal is acted on.
  return left.iriWords.some(leftWord => right.iriWords.some(rightWord => wordsMayBeEqual(leftWord, rightWord)));
}
