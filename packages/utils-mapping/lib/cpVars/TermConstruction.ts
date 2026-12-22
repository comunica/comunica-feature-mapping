import type * as RDF from '@rdfjs/types';
import type { TermGenerator } from '../TermGenerators';
import { generateTermOfPartTexts, getPartTextsGeneratingTerm, sameTermsHaveSamePartTexts } from '../TermGenerators';
import type { RangeSet } from './RangeSet';
import { iriRange, literalRange, rangeOfPosition, tripleTermRange } from './RangeSet';
import { DF, tripleTerm, triplePositions } from './rdfDatatypes';

/**
 * A function that constructs a term from the terms of its parts, such as a triple term from its positions.
 */
export interface TermConstruction {
  /** The name by which constructions are the same function. */
  functionName: string;
  /** The term types of the terms that it constructs. */
  range: RangeSet;
  /**
   * Whether it constructs every term of those types, so that no other construction has more to say of one. A group then
   * keeps its parts once its term is known, as these may be equal to other values.
   */
  coversRange: boolean;
  /**
   * Constructs a term.
   * @param parts - The terms of its parts, in order
   * @returns the term, or `undefined` where constructing it is an error
   */
  construct: (parts: RDF.Term[]) => RDF.Term | undefined;
  /**
   * Gets the parts that a term is constructed from.
   * @param term - A term without variables
   * @returns the terms of its parts, in order, or `undefined` if it does not construct the term
   */
  getParts: (term: RDF.Term) => RDF.Term[] | undefined;
  /**
   * Checks if it and another construction only construct the same term from the same parts. One of which the terms do
   * not decide the parts, as `a-b-c` splits into `{x}-{y}` in two ways, does not even with itself.
   * @param other - The other construction
   * @returns whether equal terms have equal parts, in order
   */
  decidesSamePartsAs: (other: TermConstruction) => boolean;
}

/** The construction of a triple term from its subject, predicate and object. */
export const tripleTermConstruction: TermConstruction = {
  functionName: 'triple',
  range: tripleTermRange,
  coversRange: true,
  construct: ([ subject, predicate, object ]) =>
    [ subject, predicate, object ].every((term, index) =>
      rangeOfPosition(triplePositions[index]).has(term.termType)) ?
      tripleTerm(subject, predicate, object) :
      undefined,
  getParts: term => term.termType === 'Quad' && term.graph.termType === 'DefaultGraph' ?
    triplePositions.map(position => term[position]) :
    undefined,
  decidesSamePartsAs: other => other === tripleTermConstruction,
};

/**
 * The construction of the term of a term generator from the texts of its varying parts, as xsd:string literals.
 */
export class GeneratedTermConstruction implements TermConstruction {
  public readonly functionName: string;
  public readonly range: RangeSet;
  public readonly coversRange = false;

  /**
   * @param generator - The term generator
   */
  public constructor(private readonly generator: TermGenerator) {
    // The function is the generator without its varying parts
    const parts = generator.parts.map(part => typeof part === 'string' ? part : null);
    this.functionName = JSON.stringify({ ...generator, parts });
    this.range = generator.kind === 'iri' ? iriRange : literalRange;
  }

  public construct(parts: RDF.Term[]): RDF.Term | undefined {
    return generateTermOfPartTexts(this.generator, parts.map(part => part.value));
  }

  public getParts(term: RDF.Term): RDF.Term[] | undefined {
    return getPartTextsGeneratingTerm(this.generator, term)?.map(partText => DF.literal(partText));
  }

  public decidesSamePartsAs(other: TermConstruction): boolean {
    return other instanceof GeneratedTermConstruction && sameTermsHaveSamePartTexts(this.generator, other.generator);
  }
}
