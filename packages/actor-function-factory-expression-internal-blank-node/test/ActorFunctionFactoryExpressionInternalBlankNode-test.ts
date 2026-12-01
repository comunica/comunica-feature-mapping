import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { Expression, IInternalEvaluator } from '@comunica/types';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import {
  BlankNode,
  isExpressionError,
  NamedNode,
  StringLiteral,
  Variable,
} from '@comunica/utils-expression-evaluator';
import { getMockInternalEvaluator } from '@comunica/utils-jest';
import type * as RDF from '@rdfjs/types';
import { DataFactory } from 'rdf-data-factory';
import { ActorFunctionFactoryExpressionInternalBlankNode, ExpressionFunctionInternalBlankNode } from '../lib';

const DF = new DataFactory();
const BF = new BindingsFactory(DF);

describe('ActorFunctionFactoryExpressionInternalBlankNode', () => {
  let blankNode: ExpressionFunctionInternalBlankNode;
  const exprEval = getMockInternalEvaluator(undefined, new ActionContext({ [KeysInitQuery.dataFactory.name]: DF }));
  const mapping = BF.bindings([[ DF.variable('id'), DF.literal('1') ]]);

  async function apply(args: Expression[], evaluator: IInternalEvaluator = exprEval): Promise<Expression> {
    return blankNode.apply({ args, mapping, exprEval: evaluator });
  }

  beforeEach(async() => {
    const actor = new ActorFunctionFactoryExpressionInternalBlankNode({ name: 'actor', bus: new Bus({ name: 'bus' }) });
    blankNode = <ExpressionFunctionInternalBlankNode> await actor.run(<any> {});
  });

  it('should be registered under the internal blank node function name', () => {
    expect(blankNode.operator).toBe('internal://blank');
  });

  it('should give the same blank node for the same arguments, labelled by their encoding', async() => {
    const expected = new BlankNode(ExpressionFunctionInternalBlankNode
      .getBlankNodeLabel(',literal,9:address 1,39:http://www.w3.org/2001/XMLSchema#string,0:,0:'));
    await expect(apply([ new StringLiteral('address 1') ])).resolves.toEqual(expected);
    await expect(apply([ new StringLiteral('address 1') ])).resolves.toEqual(expected);
  });

  it('should take any number of arguments, kept apart by their encoding', async() => {
    const one = await apply([ new StringLiteral('a,1'), new Variable('?id') ]);
    const other = await apply([ new StringLiteral('a'), new StringLiteral('1,1') ]);
    expect(one).not.toEqual(other);
    await expect(apply([ new NamedNode('ex:a') ])).resolves.not.toEqual(await apply([ new StringLiteral('ex:a') ]));
  });

  it('should evaluate the arguments with an evaluator that can not read terms directly', async() => {
    const evaluator = <IInternalEvaluator> <unknown> {
      context: exprEval.context,
      evaluatorExpressionEvaluation: async(expression: Expression) => expression,
    };
    await expect(apply([ new NamedNode('ex:a') ], evaluator)).resolves.toEqual(await apply([ new NamedNode('ex:a') ]));
  });

  it('should give an expression error on an argument without value, so that no blank node is generated', async() => {
    const error = await apply([ new Variable('?missing') ]).catch((thrown: Error) => thrown);
    expect(isExpressionError(<Error> error)).toBe(true);
  });

  describe('encodeTerm', () => {
    it('should encode every term type as sparql-view-unfold does', () => {
      expect(ExpressionFunctionInternalBlankNode.encodeTerm(DF.namedNode('ex:a'))).toBe(',iri,4:ex:a');
      expect(ExpressionFunctionInternalBlankNode.encodeTerm(DF.literal('é', 'en')))
        .toBe(',literal,1:é,53:http://www.w3.org/1999/02/22-rdf-syntax-ns#langString,2:en,0:');
      expect(ExpressionFunctionInternalBlankNode.encodeTerm(DF.blankNode('b'))).toBe(',bnode,1:b');
      expect(ExpressionFunctionInternalBlankNode.encodeTerm(DF.literal('a', { language: 'ar', direction: 'rtl' })))
        .toBe(',literal,1:a,56:http://www.w3.org/1999/02/22-rdf-syntax-ns#dirLangString,2:ar,3:rtl');
      // A literal of an implementation without base directions
      const literalWithoutDirection = <RDF.Literal> {
        termType: 'Literal',
        value: 'a',
        language: '',
        datatype: DF.namedNode('ex:t'),
      };
      expect(ExpressionFunctionInternalBlankNode.encodeTerm(literalWithoutDirection)).toBe(',literal,1:a,4:ex:t,0:,0:');
      const quad = DF.quad(DF.namedNode('s'), DF.namedNode('p'), DF.blankNode('o'));
      expect(ExpressionFunctionInternalBlankNode.encodeTerm(quad)).toBe(',triple,iri,1:s,iri,1:p,bnode,1:o');
    });
  });

  describe('getBlankNodeLabel', () => {
    it('should give different labels for strings that differ in special characters only', () => {
      expect(ExpressionFunctionInternalBlankNode.getBlankNodeLabel('a b'))
        .not.toBe(ExpressionFunctionInternalBlankNode.getBlankNodeLabel('a_b'));
      expect(ExpressionFunctionInternalBlankNode.getBlankNodeLabel('a_20_b'))
        .not.toBe(ExpressionFunctionInternalBlankNode.getBlankNodeLabel('a b'));
    });
  });
});
