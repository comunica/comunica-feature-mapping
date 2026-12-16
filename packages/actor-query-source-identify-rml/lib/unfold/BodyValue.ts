import type { Algebra, AlgebraFactory } from '@comunica/utils-algebra';
import type { Word } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { someTermsNested, TRIPLE_TERM_NAMES } from 'rdf-terms';

/**
 * A value in the solutions of the body of a view definition:
 * a term of the body, or an expression over its terms, such as the subject of a triple term.
 */
export type BodyValue = RDF.Term | Algebra.Expression;

/**
 * What the body of a view definition binds a variable to, if it binds it: one constant term,
 * or IRIs of some words, such as those of a template.
 */
export type KnownBinding = { term: RDF.Term } | { iriWords: Word[] };

/**
 * Check if a value is an RDF term, rather than an expression.
 * @param value A value of a body.
 * @return If it has a term type.
 */
export function isTerm(value: BodyValue): value is RDF.Term {
  return 'termType' in value;
}

/**
 * Check if a triple term holds variables, also within the triple terms that it holds.
 * @param tripleTerm A triple term.
 * @return If the triple term differs per solution.
 */
export function hasVariables(tripleTerm: RDF.BaseQuad): boolean {
  return someTermsNested(tripleTerm, term => term.termType === 'Variable');
}

/**
 * Create the call of a SPARQL function.
 * @param algebraFactory The factory to create expressions with.
 * @param operator The name of the function.
 * @param args The values to call it on.
 * @return The expression.
 */
export function createCall(algebraFactory: AlgebraFactory, operator: string, args: BodyValue[]): Algebra.Expression {
  return algebraFactory.createOperatorExpression(operator, args.map(arg => toExpression(algebraFactory, arg)));
}

/**
 * Get the expression of a value of a body.
 * @param algebraFactory The factory to create expressions with.
 * @param value A value.
 * @return The value itself if it is an expression, or else the expression of the term, which builds a triple term
 *   with variables with TRIPLE.
 */
export function toExpression(algebraFactory: AlgebraFactory, value: BodyValue): Algebra.Expression {
  if (!isTerm(value)) {
    return value;
  }
  if (value.termType === 'Quad' && hasVariables(value)) {
    return createCall(algebraFactory, 'triple', TRIPLE_TERM_NAMES.map(position => value[position]));
  }
  return algebraFactory.createTermExpression(value);
}
