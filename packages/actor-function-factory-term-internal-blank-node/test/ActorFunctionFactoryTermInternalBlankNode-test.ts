import { Bus } from '@comunica/core';
import { BlankNode, NamedNode, StringLiteral } from '@comunica/utils-expression-evaluator';
import { getMockInternalEvaluator } from '@comunica/utils-jest';
import { DataFactory } from 'rdf-data-factory';
import { ActorFunctionFactoryTermInternalBlankNode, TermFunctionInternalBlankNode } from '../lib';

const DF = new DataFactory();

describe('ActorFunctionFactoryTermInternalBlankNode', () => {
  let termFunction: TermFunctionInternalBlankNode;

  beforeEach(async() => {
    const actor = new ActorFunctionFactoryTermInternalBlankNode({ name: 'actor', bus: new Bus({ name: 'bus' }) });
    termFunction = <TermFunctionInternalBlankNode> await actor.run(<any> {});
  });

  it('should be registered under the internal blank node function name', () => {
    expect(termFunction.operator).toBe('internal://blank');
  });

  it('should give the same blank node for the same arguments', () => {
    const evaluator = getMockInternalEvaluator();
    const args = [ new StringLiteral('address 1'), new NamedNode('ex:a'), new BlankNode('b') ];
    expect(termFunction.applyOnTerms(args, evaluator))
      .toEqual(new BlankNode('internalL9_3a_address_20_1N4_3a_ex_3a_aB1_3a_b'));
    expect(termFunction.applyOnTerms(args, evaluator)).toEqual(termFunction.applyOnTerms(args, evaluator));
    expect(termFunction.applyOnTerms([], evaluator)).toEqual(new BlankNode('internal'));
    expect(termFunction.checkArity([])).toBe(true);
    expect(termFunction.checkArity(args)).toBe(true);
  });

  it('should give literals with the same lexical form the same blank node', () => {
    expect(TermFunctionInternalBlankNode.getBlankNodeLabel([ DF.literal('1', DF.namedNode('ex:integer')) ]))
      .toBe(TermFunctionInternalBlankNode.getBlankNodeLabel([ DF.literal('1') ]));
  });

  it.each([
    [ 'in special characters only', [ DF.literal('a b') ], [ DF.literal('a_b') ]],
    [ 'in the encoding of a special character', [ DF.literal('a_20_b') ], [ DF.literal('a b') ]],
    [ 'in their term type', [ DF.namedNode('a') ], [ DF.blankNode('a') ]],
    [ 'in being a literal or IRI', [ DF.namedNode('a') ], [ DF.literal('a') ]],
    [ 'in where a term ends', [ DF.literal('a'), DF.literal('b') ], [ DF.literal('ab') ]],
    [ 'in a term that looks like two', [ DF.literal('aL1:b') ], [ DF.literal('a'), DF.literal('b') ]],
    [ 'in their order', [ DF.literal('a'), DF.namedNode('b') ], [ DF.namedNode('b'), DF.literal('a') ]],
  ])('should give different labels for terms that differ %s', (_, left, right) => {
    expect(TermFunctionInternalBlankNode.getBlankNodeLabel(left))
      .not.toBe(TermFunctionInternalBlankNode.getBlankNodeLabel(right));
  });
});
