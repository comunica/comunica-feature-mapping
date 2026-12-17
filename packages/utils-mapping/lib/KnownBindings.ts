import type { Algebra as AlgebraTypes } from '@comunica/utils-algebra';
import { Algebra, isKnownSubType } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';
import { DF } from './cpVars/rdfDatatypes';
import { termIsStaticTerm } from './cpVars/typeGuards';
import { getIriWordBindings } from './Variables';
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
 * Get what a value is known to be if it is one of some terms: that term if they are the same, or else their IRIs.
 * @param terms The terms the value may be.
 * @return What it is known to be, or undefined if nothing is known.
 */
export function getKnownBindingOfTerms(terms: RDF.Term[]): KnownBinding | undefined {
  const [ first, ...others ] = terms;
  if (first && others.every(term => term.equals(first))) {
    return getKnownBindingOfTerm(first);
  }
  const iris = new Set(terms.map(term => term.termType === 'NamedNode' ? term.value : undefined));
  return iris.size === 0 || iris.has(undefined) ? undefined : { iriWords: [ ...iris ].map(iri => [ iri ]) };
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
  // A constant IRI is one word of one string, which a join repeats for every operand that binds it
  const iris = new Set(knownBinding.iriWords.map(word => word.length === 1 ? word[0] : undefined));
  const [ iri ] = iris;
  return iris.size === 1 && iri !== undefined ? DF.namedNode(iri) : undefined;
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
 * Get what an operation binds its variables to, as far as the walk of {@link getIriWordBindings} finds: the words of
 * IRIs, including the one word of a constant IRI.
 * The optimizers write the other constants of a view definition into its head, so no walk looks for them.
 * @param operation An operation.
 * @return What it binds each of those variables to.
 */
export function getKnownBindings(operation: AlgebraTypes.Operation): Map<string, KnownBinding> {
  return new Map([ ...getIriWordBindings(operation) ].map(([ name, iriWords ]) => [ name, { iriWords }]));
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
