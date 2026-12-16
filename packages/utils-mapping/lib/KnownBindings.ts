import type * as RDF from '@rdfjs/types';
import type { Word } from './WordEquations';
import { getIriWordsOfTerm, wordsMayBeEqual } from './WordEquations';

/**
 * What a variable or an expression is known to be bound to: IRIs of some words, such as those of a template or the one
 * word of an IRI, or one constant term that is no IRI.
 */
export type KnownBinding = { iriWords: Word[] } | { term: RDF.Term };

/**
 * Get what a constant is known to be.
 * @param term A term without variables.
 * @return The word of an IRI, or else the term itself.
 */
export function toKnownBinding(term: RDF.Term): KnownBinding {
  const iriWords = getIriWordsOfTerm(term);
  return iriWords ? { iriWords } : { term };
}

/**
 * Check if two known bindings may be the same term.
 * @param left What one value is known to be bound to.
 * @param right What another value is known to be bound to.
 * @return False if they are never the same term; true otherwise.
 */
export function knownBindingsMayBeEqual(left: KnownBinding, right: KnownBinding): boolean {
  if ('term' in left || 'term' in right) {
    // A constant that is no IRI is only the same as itself
    return 'term' in left && 'term' in right && left.term.equals(right.term);
  }
  // ASSUMPTION: the words over-approximate the IRIs that a template gives, and every variable of a word is one of its
  // own (see getIriWords and wordsMayBeEqual), so only their answer that two words are never equal is acted on.
  return left.iriWords.some(leftWord => right.iriWords.some(rightWord => wordsMayBeEqual(leftWord, rightWord)));
}

