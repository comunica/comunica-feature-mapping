import { Bus } from '@comunica/core';
import type { Expression, IInternalEvaluator } from '@comunica/types';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import { isExpressionError, Literal, NamedNode, StringLiteral, Variable } from '@comunica/utils-expression-evaluator';
import { getMockInternalEvaluator } from '@comunica/utils-jest';
import { DataFactory } from 'rdf-data-factory';
import { ActorFunctionFactoryExpressionMappingToLiteral, ExpressionFunctionMappingToLiteral } from '../lib';

const DF = new DataFactory();
const BF = new BindingsFactory(DF);
const XSD = 'http://www.w3.org/2001/XMLSchema#';

describe('ActorFunctionFactoryExpressionMappingToLiteral', () => {
  let toLiteral: ExpressionFunctionMappingToLiteral;
  const exprEval = getMockInternalEvaluator();
  const mapping = BF.bindings([[ DF.variable('age'), DF.literal('42', DF.namedNode(`${XSD}integer`)) ]]);

  async function apply(args: Expression[]): Promise<Expression> {
    return toLiteral.apply({ args, mapping, exprEval });
  }

  beforeEach(async() => {
    const actor = new ActorFunctionFactoryExpressionMappingToLiteral({ name: 'actor', bus: new Bus({ name: 'bus' }) });
    toLiteral = <ExpressionFunctionMappingToLiteral> await actor.run(<any> { functionName: 'internal://mapping/to-literal' });
  });

  it('should be created for its function name', () => {
    expect(toLiteral).toBeInstanceOf(ExpressionFunctionMappingToLiteral);
  });

  it('should join the string values of the parts into a string', async() => {
    await expect(apply([ new NamedNode(`${XSD}string`), new StringLiteral('age '), new Variable('?age') ]))
      .resolves.toEqual(new StringLiteral('age 42'));
  });

  it('should give the literal its datatype', async() => {
    await expect(apply([ new NamedNode(`${XSD}integer`), new Variable('?age'), new StringLiteral('0') ]))
      .resolves.toEqual(new Literal('420', `${XSD}integer`));
  });

  it('should evaluate the datatype with an evaluator that can not read terms directly', async() => {
    const evaluator = <IInternalEvaluator> <unknown> {
      evaluatorExpressionEvaluation: async(expression: Expression) => expression,
    };
    const args = [ new NamedNode(`${XSD}integer`), new StringLiteral('1') ];
    await expect(toLiteral.apply({ args, mapping, exprEval: evaluator }))
      .resolves.toEqual(new Literal('1', `${XSD}integer`));
  });

  it('should fail the query on the datatype rdf:langString', async() => {
    const langString = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#langString';
    const error = await apply([ new NamedNode(langString), new StringLiteral('a') ]).catch((thrown: Error) => thrown);
    expect(error).toEqual(new Error(`The mapping generates the datatype <${langString}>, which requires a language tag`));
    expect(isExpressionError(<Error> error)).toBe(false);
  });

  it('should give an expression error on a reference without value', async() => {
    const error = await apply([ new NamedNode(`${XSD}string`), new Variable('?missing') ])
      .catch((thrown: Error) => thrown);
    expect(isExpressionError(<Error> error)).toBe(true);
  });
});
