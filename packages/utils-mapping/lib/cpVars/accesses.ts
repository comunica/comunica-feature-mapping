import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';
import type { TriplePosition } from './rdfDatatypes';
import { isTriplePosition } from './rdfDatatypes';

/**
 * A variable read through a chain of accessors: `?x`, `SUBJECT(?x)`, `OBJECT(SUBJECT(?x))`.
 *
 * An assertion is about an access rather than a variable, since a triple term is constrained one position
 * at a time. The chain reads left to right from the root, so `{ name: 'o', positions: [ 'subject',
 * 'object' ]}` is `OBJECT(SUBJECT(?o))`, and the zero-length access is the variable itself.
 */
export interface Access {
  name: string;
  positions: readonly TriplePosition[];
}

/**
 * The access an expression reads, when that is all it does: a variable, or a chain of `SUBJECT` /
 * `PREDICATE` / `OBJECT` around one.
 * @param expression - The expression to read
 * @param acc - The positions collected so far, filled in by the recursion
 * @returns the access, or `undefined` when the expression does more than read one
 */
export function asAccess(expression: Algebra.Expression, acc: TriplePosition[] = []): Access | undefined {
  if (expression.subType === Algebra.ExpressionTypes.TERM) {
    return expression.term.termType === 'Variable' ?
        { name: expression.term.value, positions: acc.reverse() } :
      undefined;
  }
  if (expression.subType === Algebra.ExpressionTypes.OPERATOR && expression.args.length === 1 &&
      isTriplePosition(expression.operator)) {
    acc.push(expression.operator);
    return asAccess(expression.args[0], acc);
  }
  return undefined;
}

/**
 * The component a triple term holds in a position.
 * @param term - The term to read
 * @param position - The position to read
 * @returns the component, or `undefined` for anything that is not a triple term - the graph is what tells
 * the two apart, a quad carrying one being a generalised statement rather than a term
 */
export function componentOf(term: RDF.Term, position: TriplePosition): RDF.Term | undefined {
  if (term.termType !== 'Quad' || term.graph.termType !== 'DefaultGraph') {
    return undefined;
  }
  return term[position];
}

/**
 * The component a term holds along a chain of positions, as an access reads it.
 * @param term - The term to read
 * @param positions - The positions to read, outermost first
 * @returns the component, or `undefined` where a position is read of anything but a triple term
 */
export function componentAlong(term: RDF.Term | undefined, positions: readonly TriplePosition[]): RDF.Term | undefined {
  return positions.reduce<RDF.Term | undefined>(
    (component, position) => component === undefined ? undefined : componentOf(component, position),
    term,
  );
}
