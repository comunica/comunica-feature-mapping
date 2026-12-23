import type * as RDF from '@rdfjs/types';
import type { Algebra } from '@traqula/algebra-transformations-1-2';
import { AlgebraFactory } from '@traqula/algebra-transformations-1-2';
import type { AssertionView } from '../../lib';
import {
  createBooleanExpression,
  createTransformationContext,
  datatypeInteger,
  DF,
  FUNCTION_MAPPING_TO_IRI,
  substituteInExpression,
  xsd,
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

  it('writes a term into a part to-iri encodes as the text it inserts, and folds the IRI it then generates', () => {
    const toIri = (encoding: string, ...parts: Algebra.Expression[]): Algebra.Expression =>
      AF.createNamedExpression(DF.namedNode(FUNCTION_MAPPING_TO_IRI), [
        term(DF.literal('ex:')),
        term(DF.literal(encoding)),
        term(DF.literal('ex:s/')),
        ...parts,
      ]);
    expect(substitute(toIri('iri', term(x)), { x: DF.literal('a b') })).toEqual(term(DF.namedNode('ex:s/a%20b')));
    expect(substitute(toIri('iri', term(x), term(DF.variable('y'))), { x: DF.literal('a b') }))
      .toEqual(toIri('iri', term(DF.literal('a%20b')), term(DF.variable('y'))));
    expect(substitute(toIri('unencoded-iri', term(x)), { x: DF.literal('a b') }))
      .toEqual(toIri('unencoded-iri', term(DF.literal('a b'))));
    expect(substitute(toIri('iri', term(x)), { x: DF.quad(a, p, b) })).toEqual(toIri('iri', term(x)));
    // A part that is no variable is inserted as is
    expect(substitute(toIri('iri', operator('subject', term(DF.quad(a, p, b))))))
      .toEqual(term(DF.namedNode('ex:s/ex:a')));
  });

  it('folds = of two arguments only, to true for identical literals', () => {
    const integer = term(DF.literal('1', datatypeInteger));
    expect(substitute(operator('=', integer, integer))).toEqual(createBooleanExpression(c, true));
    const distinct = operator('=', integer, term(DF.literal('01', datatypeInteger)));
    expect(substitute(distinct)).toEqual(distinct);
    const threeArguments = operator('=', term(a), term(a), term(a));
    expect(substitute(threeArguments)).toEqual(threeArguments);
  });

  it('keeps = of a term that may not equal itself, also in a triple term, and of a variable that may be one', () => {
    const notEqual = [
      DF.literal('NaN', DF.namedNode(`${xsd}double`)),
      // An error, as they are ill-typed, or not known to be well-typed
      DF.literal('abc', datatypeInteger),
      DF.literal('2020-13-45', DF.namedNode(`${xsd}date`)),
      DF.literal('300', DF.namedNode(`${xsd}unsignedByte`)),
      DF.literal('a', { language: 'en', direction: 'ltr' }),
    ];
    for (const operand of [ ...notEqual, ...notEqual.map(literal => DF.quad(a, p, literal)), x ]) {
      const equal = operator('=', term(operand), term(operand));
      expect(substitute(equal, { x })).toEqual(equal);
    }
  });

  it('folds = of a term that equals itself to true', () => {
    for (const operand of [
      a,
      DF.literal('NaN'),
      DF.literal('a', 'en'),
      DF.literal('a', DF.namedNode('ex:datatype')),
      DF.literal('2020-01-31', DF.namedNode(`${xsd}date`)),
      DF.quad(a, p, b),
    ]) {
      expect(substitute(operator('=', term(operand), term(operand)))).toEqual(createBooleanExpression(c, true));
    }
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
