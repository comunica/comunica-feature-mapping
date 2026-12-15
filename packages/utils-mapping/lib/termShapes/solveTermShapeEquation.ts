import type { ITermShape, ITermShapeHole } from './TermShape';
import { getFixedTextOf } from './TermShape';

const RDF_LANG_STRING = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#langString';

/**
 * What is known of the equation `left = right` between a term of one shape and a term of another.
 * It is the word equation between their texts, of which the holes are the unknowns, next to the check of their kinds.
 */
export type TermShapeEquationSolution =
  /**
   * No term of one shape is the same term as a term of the other.
   */
  | { type: 'unsatisfiable' }
  /**
   * Terms of the shapes are the same term if and only if the holes of every pair have the same text.
   */
  | { type: 'equalHoles'; holePairs: [left: ITermShapeHole, right: ITermShapeHole][] }
  /**
   * Terms of the shapes may be the same term, on a condition that this does not work out.
   */
  | { type: 'undecided' };

/**
 * Solve the equation between a term of one shape and a term of another, as far as three plain checks go.
 * A general solver of word equations is not needed for the shapes of templates, and none is tried.
 *
 * 1. Terms of different kinds are never the same: an IRI and a literal, or literals of different datatypes.
 * 2. Texts that are equal start and end alike: `http://ex.org/stop/{id}` is never `http://ex.org/route/{id}`.
 * 3. Texts with the same fixed text between the same number of holes are equal exactly if their holes are, if the
 *    text can be split in one way only: `a/{x}` is `a/{y}` exactly if `{x}` is `{y}`.
 *
 * @param left A term shape.
 * @param right A term shape.
 * @return That the equation never holds, the holes that it equates, or that it is undecided.
 */
export function solveTermShapeEquation(left: ITermShape, right: ITermShape): TermShapeEquationSolution {
  if (areOfDifferentKinds(left, right) || !canHaveEqualTexts(left, right)) {
    return { type: 'unsatisfiable' };
  }
  const holePairs = pairHolesOfEqualSkeletons(left, right);
  if (holePairs && isOfKnownKind(left) && isOfKnownKind(right) && splitTextInOneWay(left, right)) {
    return { type: 'equalHoles', holePairs };
  }
  return { type: 'undecided' };
}

/**
 * Check if terms of two shapes are of different kinds, so that they are different terms whatever their texts are.
 * @param left A term shape.
 * @param right A term shape.
 * @return If they differ in term type, or in a datatype or language that both know.
 */
function areOfDifferentKinds(left: ITermShape, right: ITermShape): boolean {
  const differWhereKnown = (leftValue?: string, rightValue?: string): boolean =>
    leftValue !== undefined && rightValue !== undefined && leftValue !== rightValue;
  return left.termType !== right.termType ||
    differWhereKnown(left.datatype, right.datatype) ||
    differWhereKnown(left.language, right.language);
}

/**
 * Check if the kind of the terms of a shape is fully known, so that only their text is left to compare.
 * @param termShape A term shape.
 * @return If it is an IRI, or a literal of a known datatype, and of a known language if it has one.
 */
function isOfKnownKind(termShape: ITermShape): boolean {
  return termShape.termType === 'NamedNode' || (termShape.datatype !== undefined &&
    (termShape.datatype !== RDF_LANG_STRING || termShape.language !== undefined));
}

/**
 * Check if the texts of two shapes can be equal, by what is cheap to compare.
 * A text without holes is matched against the other shape, which is exact as holes are filled independently.
 * Two texts with holes are only compared by their fixed starts and ends, so this may hold where no texts are equal.
 * @param left A term shape.
 * @param right A term shape.
 * @return False if their texts are never equal.
 */
function canHaveEqualTexts(left: ITermShape, right: ITermShape): boolean {
  const leftFixedText = getFixedTextOf(left);
  if (leftFixedText !== undefined) {
    return createTextPattern(right).test(leftFixedText);
  }
  const rightFixedText = getFixedTextOf(right);
  if (rightFixedText !== undefined) {
    return createTextPattern(left).test(rightFixedText);
  }
  const [ leftStart, rightStart ] = [ left, right ].map(({ parts }) => typeof parts[0] === 'string' ? parts[0] : '');
  const [ leftEnd, rightEnd ] = [ left, right ].map(({ parts }) => {
    const lastPart = parts.at(-1);
    return typeof lastPart === 'string' ? lastPart : '';
  });
  return (leftStart.startsWith(rightStart) || rightStart.startsWith(leftStart)) &&
    (leftEnd.endsWith(rightEnd) || rightEnd.endsWith(leftEnd));
}

/**
 * Create the regular expression of the texts of a shape, as the paper "Query-Specific Pruning of RML Mappings"
 * (Min Oo and Hartig) does for a template: fixed text as it is, and any number of the characters of a hole per hole.
 * @param termShape A term shape.
 * @return A regular expression that matches exactly the texts that fill the holes with characters they can hold.
 */
function createTextPattern(termShape: ITermShape): RegExp {
  const partPatterns = termShape.parts.map(part => typeof part === 'string' ?
    part.replaceAll(/[$()*+./?[\\\]^{|}]/gu, String.raw`\$&`) :
    `${part.characterClass ?? '[^]'}*`);
  return new RegExp(`^${partPatterns.join('')}$`, 'u');
}

/**
 * Pair the holes of two shapes with the same skeleton: the same fixed texts, between the same number of holes.
 * @param left A term shape.
 * @param right A term shape.
 * @return The pairs of holes at the same place, or undefined if the skeletons differ.
 */
function pairHolesOfEqualSkeletons(
  left: ITermShape,
  right: ITermShape,
): [ITermShapeHole, ITermShapeHole][] | undefined {
  if (left.parts.length !== right.parts.length) {
    return undefined;
  }
  const holePairs: [ITermShapeHole, ITermShapeHole][] = [];
  for (const [ index, leftPart ] of left.parts.entries()) {
    const rightPart = right.parts[index];
    if (typeof leftPart !== 'string' && typeof rightPart !== 'string') {
      holePairs.push([ leftPart, rightPart ]);
    } else if (leftPart !== rightPart) {
      return undefined;
    }
  }
  return holePairs;
}

/**
 * Check if a text of two shapes with the same skeleton is split into fixed text and holes in one way only, so that
 * equal texts have equal holes. The texts `{x}-{y}` do not: `a-b-c` is `a` and `b-c`, or `a-b` and `c`.
 *
 * Every hole but the last must be followed by fixed text with a character that neither that hole nor its
 * counterpart can hold. The first such character after the hole then belongs to that fixed text in both shapes, so
 * the hole ends at the same place in both. The last hole ends where the fixed end of the text starts.
 *
 * @param left A term shape.
 * @param right A term shape with the same skeleton.
 * @return If equal texts have equal holes.
 */
function splitTextInOneWay(left: ITermShape, right: ITermShape): boolean {
  const lastHoleIndex = left.parts.findLastIndex(part => typeof part !== 'string');
  return left.parts.every((leftHole, index) => {
    if (typeof leftHole === 'string' || index === lastHoleIndex) {
      return true;
    }
    const rightHole = <ITermShapeHole> right.parts[index];
    const separator = left.parts[index + 1];
    return typeof separator === 'string' &&
      [ ...separator ].some(character => !canHold(leftHole, character) && !canHold(rightHole, character));
  });
}

/**
 * Check if the text of a hole can hold a character.
 * @param hole A hole.
 * @param character A single character.
 * @return If it can.
 */
function canHold(hole: ITermShapeHole, character: string): boolean {
  return hole.characterClass === undefined || new RegExp(`^${hole.characterClass}$`, 'u').test(character);
}
