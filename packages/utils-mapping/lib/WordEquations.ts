import { Algebra, isKnownSubType } from '@comunica/utils-algebra';
import { FUNCTION_MAPPING_TO_IRI } from './MappingFunctionNames';

/**
 * A word: a string with variables, as the concatenation of its parts.
 * A string part is itself, and an undefined part is a variable, which stands for any string, apart from the others.
 * @example `[ 'http://example.org/stops/', undefined ]` is every string that starts with `http://example.org/stops/`.
 */
export type Word = readonly (string | undefined)[];

/**
 * Check if two words may be the same string: if their variables can be given strings that make them equal.
 * This solves the word equation of both, which is decidable here as no variable occurs twice.
 * @example `http://example.org/stops/{x}` may equal `http://example.org/{y}`, but not `http://example.org/routes/{y}`.
 * @param left A word.
 * @param right Another word.
 * @return If some strings for their variables make them equal.
 */
export function wordsMayBeEqual(left: Word, right: Word): boolean {
  const leftSymbols = toSymbols(left);
  const rightSymbols = toSymbols(right);
  // Whether the symbols of left from i and those of right from j may be the same string, at mayBeEqual[i][j]
  const mayBeEqual = Array.from({ length: leftSymbols.length + 1 }, () =>
    Array.from<boolean>({ length: rightSymbols.length + 1 }).fill(false));
  for (let i = leftSymbols.length; i >= 0; i--) {
    for (let j = rightSymbols.length; j >= 0; j--) {
      const leftSymbol = leftSymbols[i];
      const rightSymbol = rightSymbols[j];
      if (i === leftSymbols.length && j === rightSymbols.length) {
        mayBeEqual[i][j] = true;
      } else if (leftSymbol === undefined && i < leftSymbols.length) {
        // A variable stands for no more characters, or for one more of the other word
        mayBeEqual[i][j] = mayBeEqual[i + 1][j] || (j < rightSymbols.length && mayBeEqual[i][j + 1]);
      } else if (rightSymbol === undefined && j < rightSymbols.length) {
        mayBeEqual[i][j] = mayBeEqual[i][j + 1] || (i < leftSymbols.length && mayBeEqual[i + 1][j]);
      } else {
        // Two characters, or the end of one word and a character of the other
        mayBeEqual[i][j] = leftSymbol !== undefined && leftSymbol === rightSymbol && mayBeEqual[i + 1][j + 1];
      }
    }
  }
  return mayBeEqual[0][0];
}

/**
 * Split a word into its characters, each variable being one symbol.
 * @param word A word.
 * @return Its characters, and undefined for each variable.
 */
function toSymbols(word: Word): (string | undefined)[] {
  return word.flatMap(part => part === undefined ? [ undefined ] : [ ...part ]);
}

/**
 * Get the words of which an expression only gives IRIs: an IRI itself, or a call of `to-iri`.
 * `to-iri` gives its value, or its base IRI followed by its value if the value is no valid absolute IRI by itself.
 * Each part that is not a string is a variable, as an encoded referenced value is still some string.
 * @param expression An expression.
 * @return The words of which every IRI that the expression gives is one, or undefined if it may give another term.
 */
export function getIriWords(expression: Algebra.Expression): Word[] | undefined {
  if (isKnownSubType(expression, Algebra.ExpressionTypes.TERM)) {
    return expression.term.termType === 'NamedNode' ? [[ expression.term.value ]] : undefined;
  }
  if (!isKnownSubType(expression, Algebra.ExpressionTypes.NAMED) || expression.name.value !== FUNCTION_MAPPING_TO_IRI) {
    return undefined;
  }
  const [ base, , ...parts ] = expression.args.map(argument =>
    isKnownSubType(argument, Algebra.ExpressionTypes.TERM) && argument.term.termType === 'Literal' ?
      argument.term.value :
      undefined);
  return [ parts, [ base, ...parts ]];
}
