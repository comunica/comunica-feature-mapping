import { Algebra, isKnownSubType } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';
import { FUNCTION_MAPPING_TO_IRI } from './MappingFunctionNames';

/**
 * A word: a string with variables, as the concatenation of its parts.
 * A string part is itself, and an undefined part is a variable, which stands for any string, apart from the others.
 * @example `[ 'http://example.org/stops/', undefined ]` is every string that starts with `http://example.org/stops/`.
 */
export type Word = readonly (string | undefined)[];

/**
 * Check if two words may be the same string: if their variables can be given strings that make them equal.
 * Each variable part is a variable of its own, so a variable that occurs twice, such as a reference that a template
 * uses twice, is taken as two. That only adds solutions: false also holds for the word equation with the repeated
 * variable, while true may not, so that a caller only drops what is never equal. Without repeated variables, the answer
 * is exact, and the equation is solved in time proportional to the product of the lengths of both words.
 * @example `http://example.org/stops/{x}` may equal `http://example.org/{y}`, but not `http://example.org/routes/{y}`.
 * @param left A word.
 * @param right Another word.
 * @return If some strings for their variables make them equal.
 */
export function wordsMayBeEqual(left: Word, right: Word): boolean {
  const allLeftSymbols = toSymbols(left);
  const allRightSymbols = toSymbols(right);
  // The characters before the first variable of either word, and after its last one, are the same in any solution:
  // comparing them first decides most equations, such as templates with another path, without the table below
  let start = 0;
  let leftEnd = allLeftSymbols.length;
  let rightEnd = allRightSymbols.length;
  while (start < leftEnd && start < rightEnd && allLeftSymbols[start] !== null && allRightSymbols[start] !== null) {
    if (allLeftSymbols[start] !== allRightSymbols[start]) {
      return false;
    }
    start++;
  }
  while (leftEnd > start && rightEnd > start && allLeftSymbols[leftEnd - 1] !== null &&
    allRightSymbols[rightEnd - 1] !== null) {
    if (allLeftSymbols[--leftEnd] !== allRightSymbols[--rightEnd]) {
      return false;
    }
  }
  const leftSymbols = allLeftSymbols.slice(start, leftEnd);
  const rightSymbols = allRightSymbols.slice(start, rightEnd);
  // Whether the symbols of left from i and those of right from j may be the same string, at mayBeEqual[i][j]
  const mayBeEqual = Array.from({ length: leftSymbols.length + 1 }, () =>
    Array.from<boolean>({ length: rightSymbols.length + 1 }).fill(false));
  mayBeEqual[leftSymbols.length][rightSymbols.length] = true;
  for (let i = leftSymbols.length; i >= 0; i--) {
    for (let j = rightSymbols.length; j >= 0; j--) {
      if (leftSymbols[i] === null) {
        // ASSUMPTION: every variable is free and occurs once, so it may stand for any string, independently of the
        // others. A variable that occurs twice, or the encoding of a referenced value, is not taken into account.
        // This only adds solutions, so false is exact and true may not be: callers may only drop on false.
        // A variable stands for no more characters, or for one more of the other word
        mayBeEqual[i][j] = mayBeEqual[i + 1][j] || (j < rightSymbols.length && mayBeEqual[i][j + 1]);
      } else if (rightSymbols[j] === null) {
        mayBeEqual[i][j] = mayBeEqual[i][j + 1] || (i < leftSymbols.length && mayBeEqual[i + 1][j]);
      } else if (i < leftSymbols.length && j < rightSymbols.length) {
        mayBeEqual[i][j] = leftSymbols[i] === rightSymbols[j] && mayBeEqual[i + 1][j + 1];
      }
    }
  }
  return mayBeEqual[0][0];
}

/**
 * Split a word into its characters, each variable being one symbol.
 * @param word A word.
 * @return Its characters, and null for each variable.
 */
function toSymbols(word: Word): (string | null)[] {
  return word.flatMap(part => part === undefined ? [ null ] : [ ...part ]);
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
 * Get the words of which an expression only gives IRIs: an IRI itself, or a call of `to-iri`.
 * `to-iri` gives its value, or its base IRI followed by its value if the value is no valid absolute IRI by itself.
 * Each part that is not a string is a variable of its own, also if two parts reference the same value,
 * as an encoded referenced value is still some string.
 * @param expression An expression.
 * @return The words of which every IRI that the expression gives is one, or undefined if it may give another term.
 */
export function getIriWords(expression: Algebra.Expression): Word[] | undefined {
  if (isKnownSubType(expression, Algebra.ExpressionTypes.TERM)) {
    return getIriWordsOfTerm(expression.term);
  }
  if (!isKnownSubType(expression, Algebra.ExpressionTypes.NAMED) || expression.name.value !== FUNCTION_MAPPING_TO_IRI) {
    return undefined;
  }
  // ASSUMPTION: the names of the variables are dropped, so a value that the template references twice becomes two
  // independent variables, and the encoding of a referenced value is ignored. Both only add words that the template
  // may give, which keeps an answer of wordsMayBeEqual that they are never equal sound.
  const [ base, , ...parts ] = expression.args.map(argument =>
    isKnownSubType(argument, Algebra.ExpressionTypes.TERM) && argument.term.termType === 'Literal' ?
      argument.term.value :
      undefined);
  return [ parts, [ base, ...parts ]];
}
