import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';
import { DataFactory } from 'rdf-data-factory';
import { getBodyConstants } from '../lib/unfold/BodyConstants';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);

const ex = (name: string): RDF.NamedNode => DF.namedNode(`http://example.org/${name}`);
function source(...variables: string[]): Algebra.Operation {
  return AF.createJoin(variables.map(variable => AF.createPattern(DF.variable('s'), ex('p'), DF.variable(variable))));
}
function bind(input: Algebra.Operation, variable: string, value: RDF.Term | Algebra.Expression): Algebra.Operation {
  return AF.createExtend(input, DF.variable(variable), 'termType' in value ? AF.createTermExpression(value) : value);
}
function bound(variable: string): Algebra.Expression {
  return AF.createOperatorExpression('bound', [ AF.createTermExpression(DF.variable(variable)) ]);
}

describe('getBodyConstants', () => {
  it('should find the constant that a BIND binds a variable to', () => {
    expect(getBodyConstants(bind(source('a'), 'p', ex('name')))).toEqual(new Map([[ 'p', ex('name') ]]));
    expect(getBodyConstants(bind(source('a'), 'p', DF.literal('1')))).toEqual(new Map([[ 'p', DF.literal('1') ]]));
  });

  it('should only take a term without variables as a constant', () => {
    const groundTripleTerm = DF.quad(ex('a'), ex('b'), ex('c'));
    expect(getBodyConstants(bind(source('a'), 't', groundTripleTerm)))
      .toEqual(new Map([[ 't', groundTripleTerm ]]));
    expect(getBodyConstants(bind(source('a'), 't', DF.quad(ex('a'), ex('b'), DF.variable('a'))))).toEqual(new Map());
    expect(getBodyConstants(bind(source('a'), 'p', DF.variable('a')))).toEqual(new Map());
    expect(getBodyConstants(bind(source('a'), 'p', bound('a')))).toEqual(new Map());
  });

  it('should look through filters, and only keep the projected variables', () => {
    const body = bind(bind(source('a'), 'p', ex('name')), 'g', ex('graph'));
    expect(getBodyConstants(AF.createFilter(body, bound('a'))))
      .toEqual(new Map([[ 'p', ex('name') ], [ 'g', ex('graph') ]]));
    expect(getBodyConstants(AF.createProject(body, [ DF.variable('a'), DF.variable('p') ])))
      .toEqual(new Map([[ 'p', ex('name') ]]));
  });

  it('should keep the constants of a join operand that no other operand mentions', () => {
    const child = bind(source('a'), 'p', ex('name'));
    expect(getBodyConstants(AF.createJoin([ child, source('b') ]))).toEqual(new Map([[ 'p', ex('name') ]]));
  });

  it('should keep the constants of a join only if every operand that mentions them binds them to the same', () => {
    const child = bind(source('a'), 'p', ex('name'));
    expect(getBodyConstants(AF.createJoin([ child, bind(source('b'), 'p', ex('name')) ])))
      .toEqual(new Map([[ 'p', ex('name') ]]));
    expect(getBodyConstants(AF.createJoin([ child, bind(source('b'), 'p', ex('other')) ]))).toEqual(new Map());
    // Another operand may bind it to any term
    expect(getBodyConstants(AF.createJoin([ child, source('p') ]))).toEqual(new Map());
    // An operand that only reads it is left out too, as the walk does not tell reading from binding
    expect(getBodyConstants(AF.createJoin([ child, AF.createFilter(source('b'), bound('p')) ]))).toEqual(new Map());
  });

  it('should stop at any other operation', () => {
    const child = bind(source('a'), 'p', ex('name'));
    expect(getBodyConstants(AF.createUnion([ child, child ]))).toEqual(new Map());
    expect(getBodyConstants(AF.createDistinct(child))).toEqual(new Map());
    expect(getBodyConstants(AF.createLeftJoin(child, source('b')))).toEqual(new Map());
  });
});
