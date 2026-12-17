import type * as RDF from '@rdfjs/types';
import type { Algebra } from '@traqula/algebra-transformations-1-2';
import { AlgebraFactory } from '@traqula/algebra-transformations-1-2';
import type { AssertionView } from '../../lib';
import {
  createBooleanExpression,
  createTransformationContext,
  DF,
  FUNCTION_MAPPING_TO_IRI,
  substituteInExpression,
} from '../../lib';

const AF = new AlgebraFactory(DF);
const c = createTransformationContext(AF);
const x = DF.variable('x');
const a = DF.namedNode('ex:a');
const b = DF.namedNode('ex:b');
const p = DF.namedNode('ex:p');
const literal = DF.literal('l');

function term(value: RDF.Term): Algebra.Expression {
  return AF.createTermExpression(value);
}

function operator(name: string, ...args: Algebra.Expression[]): Algebra.Expression {
  return AF.createOperatorExpression(name, args);
}

/**
 * Substitute what a view fixes into an expression, and fold what becomes constant.
 * @param expression The expression.
 * @param terms The term each variable the view decides is fixed to.
 * @return The folded expression.
 */
function substitute(expression: Algebra.Expression, terms: Record<string, RDF.Term> = {}): Algebra.Expression {
  const view: AssertionView = {
    resolve: access => access.positions.length === 0 ? terms[access.name] : undefined,
    bound: new Set(Object.keys(terms)),
  };
  return substituteInExpression(c, expression, view, new Set());
}

describe('substituteInExpression', () => {
  it('substitutes into the expression of an aggregate, and leaves a wildcard as it is', () => {
    expect(substitute(AF.createAggregateExpression('sum', term(x), false), { x: a }))
      .toEqual(AF.createAggregateExpression('sum', term(a), false));
    const count = AF.createAggregateExpression('count', AF.createWildcardExpression(), false);
    expect(substitute(count)).toEqual(count);
  });

  it('writes a term into one position of a triple term, keeping the others', () => {
    expect(substitute(term(DF.quad(a, p, x)), { x: b })).toEqual(term(DF.quad(a, p, b)));
  });

  it('reads a position of a triple term written out, and of nothing else', () => {
    expect(substitute(operator('subject', term(DF.quad(a, p, b))))).toEqual(term(a));
    const unfolded = [
      operator('subject', term(a)),
      operator('subject', term(x)),
      operator('subject', term(DF.quad(a, p, b)), term(b)),
    ];
    expect(unfolded.map(expression => substitute(expression))).toEqual(unfolded);
  });

  it('decides a term type test of one ground term', () => {
    expect(substitute(operator('isiri', term(a)))).toEqual(createBooleanExpression(c, true));
    expect(substitute(operator('isliteral', term(a)))).toEqual(createBooleanExpression(c, false));
    const twoArguments = operator('isiri', term(a), term(b));
    expect(substitute(twoArguments)).toEqual(twoArguments);
  });

  it('builds a triple term out of three ground terms only', () => {
    const twoArguments = operator('triple', term(a), term(p));
    expect(substitute(twoArguments)).toEqual(twoArguments);
  });

  it('reads the string value of a ground IRI or literal only', () => {
    expect(substitute(operator('str', term(a)))).toEqual(term(DF.literal('ex:a')));
    expect(substitute(operator('str', term(x)), { x: DF.literal('l', 'en') })).toEqual(term(literal));
    const unfolded = [ operator('str', term(x)), operator('str', term(DF.quad(a, p, b))), operator('str') ];
    expect(unfolded.map(expression => substitute(expression))).toEqual(unfolded);
  });

  it('reads the IRI of a template as the string value of its referenced value', () => {
    const template = AF.createNamedExpression(DF.namedNode(FUNCTION_MAPPING_TO_IRI), [
      term(DF.literal('ex:')),
      term(DF.literal('iri')),
      term(DF.literal('ex:s/')),
      term(x),
    ]);
    const stringValueOfX = operator('sameterm', operator('str', term(x)), term(DF.literal('a')));
    expect(substitute(operator('sameterm', template, term(DF.namedNode('ex:s/a'))))).toEqual(stringValueOfX);
    expect(substitute(operator('sameterm', term(DF.namedNode('ex:s/a')), template))).toEqual(stringValueOfX);
    expect(substitute(operator('=', template, term(DF.namedNode('ex:s/a'))))).toEqual(stringValueOfX);
    expect(substitute(operator('sameterm', template, term(a)))).toEqual(createBooleanExpression(c, false));
    const constant = { ...template, args: template.args.slice(0, 3) };
    expect(substitute(operator('sameterm', constant, term(DF.namedNode('ex:s/')))))
      .toEqual(createBooleanExpression(c, true));
    const undetermined = operator('sameterm', template, term(DF.namedNode('ex:s/%EF%BF%BD')));
    expect(substitute(undetermined)).toEqual(undetermined);
    const unknown = operator('sameterm', template, term(x));
    expect(substitute(unknown)).toEqual(unknown);
  });

  it('folds = of two arguments only, to true for identical literals', () => {
    expect(substitute(operator('=', term(literal), term(literal)))).toEqual(createBooleanExpression(c, true));
    const distinct = operator('=', term(literal), term(DF.literal('m')));
    expect(substitute(distinct)).toEqual(distinct);
    const threeArguments = operator('=', term(a), term(a), term(a));
    expect(substitute(threeArguments)).toEqual(threeArguments);
  });

  it('folds a conjunction with a false operand to false', () => {
    expect(substitute(operator('&&', term(x), createBooleanExpression(c, false))))
      .toEqual(createBooleanExpression(c, false));
  });

  it('drops a true operand of a conjunction only where that keeps the boolean it gives', () => {
    const truth = createBooleanExpression(c, true);
    const isIri = operator('isiri', term(x));
    expect(substitute(operator('&&', truth, isIri))).toEqual(isIri);
    expect(substitute(operator('&&', truth, term(x)))).toEqual(operator('&&', truth, term(x)));
    expect(substitute(operator('&&', truth, term(x), isIri))).toEqual(operator('&&', term(x), isIri));
  });

  it('negates a boolean constant of one argument only', () => {
    expect(substitute(operator('!', createBooleanExpression(c, true)))).toEqual(createBooleanExpression(c, false));
    const twoArguments = operator('!', createBooleanExpression(c, true), term(x));
    expect(substitute(twoArguments)).toEqual(twoArguments);
  });
});
