import type * as RDF from '@rdfjs/types';
import { solveTermShapeEquation } from '../termShapes/solveTermShapeEquation';
import type { ITermShape } from '../termShapes/TermShape';

/**
 * The term types a position or a variable may hold, ordered by set inclusion, and optionally the shapes of its terms.
 * @example
 * const subjectRange = new RangeSet(['BlankNode', 'NamedNode']);
 * subjectRange.meet(objectRange); // RangeSet(['BlankNode', 'NamedNode'])
 */
export class RangeSet extends Set<RDF.Term['termType']> {
  /**
   * The shapes of the terms of this range: if given, every term of the range has one of them.
   * Without shapes, the range holds every term of its term types.
   */
  public readonly termShapes?: readonly ITermShape[];

  /**
   * @param termTypes - The term types of the range
   * @param termShapes - The shapes of its terms, of which those of another term type are dropped, as are the term
   * types without shape
   */
  public constructor(termTypes?: Iterable<RDF.Term['termType']>, termShapes?: readonly ITermShape[]) {
    const shapedTermTypes = termShapes && [ ...termTypes ?? [] ]
      .filter(termType => termShapes.some(termShape => termShape.termType === termType));
    super(shapedTermTypes ?? termTypes);
    this.termShapes = termShapes?.filter(termShape => this.has(termShape.termType));
  }

  /**
   * The terms this range and another both admit: those of a term type of both, and of a shape of both.
   * Terms of two shapes are in both only if the equation between the shapes can hold, which is how a join or a
   * `sameTerm` that never holds comes out as the empty range.
   * @param other - The range to meet with
   * @returns a new range holding their intersection, which keeps the shapes of this range where both have shapes
   */
  public meet(other: RangeSet): RangeSet {
    const termTypes = [ ...other.values() ].filter(x => this.has(x));
    if (this.termShapes === undefined || other.termShapes === undefined) {
      return new RangeSet(termTypes, this.termShapes ?? other.termShapes);
    }
    const otherTermShapes = other.termShapes;
    return new RangeSet(termTypes, this.termShapes.filter(termShape => otherTermShapes
      .some(otherTermShape => solveTermShapeEquation(termShape, otherTermShape).type !== 'unsatisfiable')));
  }

  /**
   * The terms any of some ranges admits.
   * @param ranges - The ranges to join
   * @returns a new range holding their union, with shapes if every range that admits a term has shapes
   */
  public static join(ranges: Iterable<RangeSet>): RangeSet {
    const inhabitedRanges = [ ...ranges ].filter(range => range.size > 0);
    return new RangeSet(
      inhabitedRanges.flatMap(range => [ ...range ]),
      inhabitedRanges.every(range => range.termShapes !== undefined) ?
        inhabitedRanges.flatMap(range => range.termShapes!) :
        undefined,
    );
  }
}

/** The term types the subject position of a triple admits: BlankNodes and NamedNodes. */
export const subjectRange = new RangeSet([ 'BlankNode', 'NamedNode' ]);

/** The term types the predicate position of a triple admits: NamedNodes only. */
export const predicateRange = new RangeSet([ 'NamedNode' ]);

/**
 * The term types the object position of a triple admits: Quads (triple terms), NamedNodes, BlankNodes and
 * Literals.
 *
 * Every term an RDF triple can hold anywhere occurs here, so this is the *top* of the lattice: the range of
 * something nothing is known about, and the value a missing entry stands for wherever ranges are stored per
 * variable or per group.
 */
export const objectRange = new RangeSet([ 'Quad', 'NamedNode', 'BlankNode', 'Literal' ]);

/**
 * The term types a graph name admits: NamedNodes and BlankNodes.
 *
 * The SPARQL grammar only allows an IRI to be written in a `GRAPH` clause, but a variable there (`GRAPH
 * ?g`) can still bind to a BlankNode graph name, so this cannot be narrowed to NamedNode.
 */
export const graphRange = new RangeSet([ 'NamedNode', 'BlankNode' ]);

/** Valid term types for a triple term. */
export const tripleTermRange = new RangeSet([ 'Quad' ]);

/** The term types of a literal: Literals only. */
export const literalRange = new RangeSet([ 'Literal' ]);

/** The term types of an IRI: NamedNodes only. */
export const iriRange = new RangeSet([ 'NamedNode' ]);

/** The term types of a blank node: BlankNodes only. */
export const blankNodeRange = new RangeSet([ 'BlankNode' ]);

/**
 * The term types the name of a `SERVICE` admits, where it is a variable.
 *
 * TODO: verify. Unlike every other range here this is an **assumption**, not something a spec states.
 */
export const serviceNameRange = new RangeSet([ 'NamedNode' ]);

/**
 * The range no term satisfies, the *bottom* of the lattice: a variable that provably never takes a value.
 *
 * Reached by narrowing two ranges with nothing in common - `?x` a Literal here and a NamedNode there -
 * which proves the operation binding it yields no solutions at all. Distinct from a variable that is simply
 * absent: bottom says the variable is in scope and never bound, where absent says it is not in scope. See
 * {@link utils/certainlyBoundVars!VRanges}.
 */
export const emptyRange = new RangeSet([]);

/**
 * The term types a position of a triple admits: any term in generalized RDF, what RDF admits otherwise.
 * @param position - The position to read
 * @param generalizedRdf - Whether the triple may be a generalized one
 * @returns the term types it admits
 */
export function rangeOfPosition(position: 'object' | 'predicate' | 'subject', generalizedRdf = false): RangeSet {
  if (generalizedRdf) {
    return objectRange;
  }
  switch (position) {
    case 'subject': {
      return subjectRange;
    }
    case 'predicate': {
      return predicateRange;
    }
    case 'object': {
      return objectRange;
    }
  }
}

/**
 * {@link rangeOfPosition} for RDF or for generalized RDF, as one function of the position.
 * @param generalizedRdf - Whether triples may be generalized ones
 * @returns the term types each position admits
 */
export function positionRangeOf(generalizedRdf: boolean): (position: 'object' | 'predicate' | 'subject') => RangeSet {
  return generalizedRdf ? generalizedPositionRange : rdfPositionRange;
}

function rdfPositionRange(position: 'object' | 'predicate' | 'subject'): RangeSet {
  return rangeOfPosition(position);
}

function generalizedPositionRange(): RangeSet {
  return objectRange;
}

/**
 * The term types a SPARQL condition names with a predicate of its own, and so the ones an assertion can be
 * about. `isNUMERIC` is not one: it asks after the datatype of a literal rather than after a kind of term.
 */
export type AssertableTermType = 'BlankNode' | 'Literal' | 'NamedNode' | 'Quad';

/** The predicate a condition states a term type with, which is also how one is written back. */
export const termTypePredicates: Readonly<Record<AssertableTermType, string>> = {
  NamedNode: 'isiri',
  BlankNode: 'isblank',
  Literal: 'isliteral',
  Quad: 'istriple',
};

/** The term types, in the order a term type test writes them, so that one range is always written one way. */
export const assertableTermTypes = <AssertableTermType[]> Object.keys(termTypePredicates);

/**
 * The term type a predicate states, `isURI` reading as the `isIRI` it is a synonym of.
 * @param operator - The operator of a unary condition
 * @returns the term type it states, or `undefined` for anything that is not one of them
 */
export function asAssertableTermType(operator: string): AssertableTermType | undefined {
  const termAssertion = operator === 'isuri' ? 'isiri' : operator;
  return assertableTermTypes.find(termType => termTypePredicates[termType] === termAssertion);
}
