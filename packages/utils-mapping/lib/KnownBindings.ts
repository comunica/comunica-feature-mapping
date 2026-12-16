import { Algebra, isKnownSubType } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';
import { termIsStaticTerm } from './cpVars/typeGuards';
import type { Word } from './WordEquations';
import { getIriWords, getIriWordsOfTerm, wordsMayBeEqual } from './WordEquations';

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
 * Get what an expression is known to give: the term without variables that it is, or the IRIs of a call of `to-iri`.
 * @param expression An expression.
 * @return What it gives, or undefined if nothing is known.
 */
export function getKnownBinding(expression: Algebra.Expression): KnownBinding | undefined {
  if (isKnownSubType(expression, Algebra.ExpressionTypes.TERM)) {
    return termIsStaticTerm(expression.term) ? toKnownBinding(expression.term) : undefined;
  }
  const iriWords = getIriWords(expression);
  return iriWords && { iriWords };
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

/**
 * Check if an expression is a `sameTerm` that never holds, as its operands never give the same term.
 * It is then false or an error, which a condition reads as false.
 * @param expression An expression.
 * @return If it is such a `sameTerm`.
 */
export function isUnsatisfiableSameTerm(expression: Algebra.Expression): boolean {
  if (!isKnownSubType(expression, Algebra.ExpressionTypes.OPERATOR) || expression.operator !== 'sameterm' ||
    expression.args.length !== 2) {
    return false;
  }
  const [ left, right ] = expression.args.map(getKnownBinding);
  return left !== undefined && right !== undefined && !knownBindingsMayBeEqual(left, right);
}
