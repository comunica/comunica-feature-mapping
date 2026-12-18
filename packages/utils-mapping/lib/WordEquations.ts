import { Algebra, isKnownSubType } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';
import type { Algebra as TraqulaAlgebra } from '@traqula/algebra-transformations-1-2';
import { getTermGenerator } from './TermGenerators';

/**
 * A word: a string with variables, as the concatenation of its parts.
 * A string part is itself, and an undefined part is a variable, which stands for any string, apart from the others.
 * @example `[ 'http://example.org/stops/', undefined ]` is every string that starts with `http://example.org/stops/`.
 */
export type Word = readonly (string | undefined)[];

/**
 * Check if two words may be the same string, taking each variable part as a variable of its own.
 * A variable that occurs twice, such as a reference that a template uses twice, is taken as two, which only turns false
 * into true, so a caller may only drop what is never equal.
 * @example `http://example.org/stops/{x}` may equal `http://example.org/{y}`, but not `http://example.org/routes/{y}`.
 * @param left A word.
 * @param right Another word.
 * @return If some strings for their variables make them equal.
 */
export function wordsMayBeEqual(left: Word, right: Word): boolean {
  const leftStrings = getStringsAroundVariables(left);
  const rightStrings = getStringsAroundVariables(right);
  if (leftStrings.length === 1) {
    return stringMatchesWord(leftStrings[0], rightStrings);
  }
  if (rightStrings.length === 1) {
    return stringMatchesWord(rightStrings[0], leftStrings);
  }
  // With a variable on both sides, the longer first string, the inner strings of both words and the longer last string
  // make a string that both words give
  const [ leftFirstString, rightFirstString ] = [ leftStrings[0], rightStrings[0] ];
  const [ leftLastString, rightLastString ] = [ leftStrings.at(-1)!, rightStrings.at(-1)! ];
  return (leftFirstString.startsWith(rightFirstString) || rightFirstString.startsWith(leftFirstString)) &&
    (leftLastString.endsWith(rightLastString) || rightLastString.endsWith(leftLastString));
}

/**
 * Get the strings before, between and after the variables of a word.
 * @param word A word.
 * @return Its strings, one more than it has variables.
 */
function getStringsAroundVariables(word: Word): string[] {
  const strings = [ '' ];
  for (const part of word) {
    if (part === undefined) {
      strings.push('');
    } else {
      strings[strings.length - 1] += part;
    }
  }
  return strings;
}

/**
 * Check if a string is one that a word gives, by matching the strings around its variables in order, each as early as
 * it occurs, which leaves the most room for the next.
 * @param value The string.
 * @param wordStrings The strings around the variables of the word.
 * @return If some strings for the variables of the word make it the string.
 */
function stringMatchesWord(value: string, wordStrings: string[]): boolean {
  const [ firstString, ...innerStrings ] = wordStrings;
  const lastString = innerStrings.pop();
  if (lastString === undefined) {
    return value === firstString;
  }
  if (!value.startsWith(firstString)) {
    return false;
  }
  let position = firstString.length;
  for (const innerString of innerStrings) {
    const found = value.indexOf(innerString, position);
    if (found < 0) {
      return false;
    }
    position = found + innerString.length;
  }
  return value.length - lastString.length >= position && value.endsWith(lastString);
}

/**
 * Get the words of a term, which is one word if it is an IRI.
 * @param term A term.
 * @return The word of an IRI, or undefined for any other term.
 */
export function getIriWordsOfTerm(term: RDF.Term): Word[] | undefined {
  return term.termType === 'NamedNode' ? [[ term.value ]] : undefined;
}

/**
 * Get the words of which an expression only gives IRIs: an IRI itself, or a call of `to-iri` as a term generator.
 * `to-iri` gives its value, or its base IRI followed by its value if the value is no valid absolute IRI by itself.
 * Each part that is not fixed text is a variable of its own, also if two parts reference the same value,
 * as an encoded referenced value, or the string value of an opaque part such as a nested call, is still some string.
 * @param expression An expression.
 * @return The words of which every IRI that the expression gives is one, or undefined if it may give another term, or
 *   if its base IRI or encoding is no constant.
 */
export function getIriWords(expression: Algebra.Expression): Word[] | undefined {
  if (isKnownSubType(expression, Algebra.ExpressionTypes.TERM)) {
    return getIriWordsOfTerm(expression.term);
  }
  // The open expression of Comunica is read as the closed one of the algebra, as the term generators read it
  const generator = getTermGenerator(<TraqulaAlgebra.Expression> expression);
  if (generator?.kind !== 'iri') {
    return undefined;
  }
  // ASSUMPTION: the names of the variables are dropped, so a value that the template references twice becomes two
  // independent variables, and the encoding of a referenced value is ignored. Both only add words that the template
  // may give, which keeps an answer of wordsMayBeEqual that they are never equal sound.
  const word = generator.parts.map(part => typeof part === 'string' ? part : undefined);
  return [ word, [ generator.baseIri, ...word ]];
}
