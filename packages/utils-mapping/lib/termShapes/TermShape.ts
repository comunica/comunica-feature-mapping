import type { Algebra } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';

/**
 * A hole of a term shape: text that is only known once the term is constructed.
 */
export interface ITermShapeHole {
  /**
   * An expression that gives the text of the hole as an xsd:string, if there is one.
   * It reads the variables of the call that constructs the term, so it only has a meaning where that call is evaluated.
   */
  text?: Algebra.Expression;
  /**
   * The source of a regular expression character class, in Unicode mode, of the characters that the text can hold,
   * such as `[\\w%]`. Without it, the text can hold any character.
   */
  characterClass?: string;
}

/**
 * A part of the text of a term shape: fixed text, or a hole.
 */
export type TermShapePart = string | ITermShapeHole;

/**
 * What is known of a term before it is constructed: its kind, and its text as fixed text with holes.
 * The text of an IRI is the IRI itself, and that of a literal is its lexical form.
 * A template `http://example.org/person/{id}` gives IRIs of the shape `http://example.org/person/` followed by a hole.
 */
export interface ITermShape {
  termType: 'NamedNode' | 'Literal';
  /**
   * The datatype IRI of a literal, if it is known.
   */
  datatype?: string;
  /**
   * The language tag of a language-tagged string in lowercase, if it is known.
   */
  language?: string;
  /**
   * The text of the term, in which no part is empty text and no fixed text follows fixed text.
   */
  parts: readonly TermShapePart[];
}

/**
 * Gives the shape that a function declares for the result of a call of itself, if any.
 * The function owns this fact, so nothing that reads shapes names a function.
 */
export type CallShapeDescriber = (functionName: string, args: Algebra.Expression[]) => ITermShape | undefined;

/**
 * Create a term shape, of which the text may have empty parts and fixed text after fixed text.
 * @param kind The kind of the term: its type, and the datatype and language of a literal if known.
 * @param parts The text of the term in order.
 * @return The shape, with adjacent fixed texts as one part and without empty parts.
 */
export function createTermShape(kind: Omit<ITermShape, 'parts'>, parts: readonly TermShapePart[]): ITermShape {
  const mergedParts: TermShapePart[] = [];
  for (const part of parts) {
    const previousPart = mergedParts.at(-1);
    if (typeof part === 'string' && typeof previousPart === 'string') {
      mergedParts[mergedParts.length - 1] = `${previousPart}${part}`;
    } else if (part !== '') {
      mergedParts.push(part);
    }
  }
  return { ...kind, parts: mergedParts };
}

/**
 * Get the shape of a term that is already known, which is a shape without holes.
 * @param term An RDF term.
 * @return The shape of an IRI or of a literal without base direction, or undefined for any other term.
 */
export function getTermShapeOfTerm(term: RDF.Term): ITermShape | undefined {
  if (term.termType === 'NamedNode') {
    return createTermShape({ termType: 'NamedNode' }, [ term.value ]);
  }
  if (term.termType === 'Literal' && !term.direction) {
    const kind = { termType: <const> 'Literal', datatype: term.datatype.value };
    return createTermShape(term.language ? { ...kind, language: term.language.toLowerCase() } : kind, [ term.value ]);
  }
}

/**
 * Get the fixed text of a term shape without holes.
 * @param termShape A term shape.
 * @return Its text, or undefined if it has a hole.
 */
export function getFixedTextOf(termShape: ITermShape): string | undefined {
  return termShape.parts.every(part => typeof part === 'string') ? termShape.parts.join('') : undefined;
}
