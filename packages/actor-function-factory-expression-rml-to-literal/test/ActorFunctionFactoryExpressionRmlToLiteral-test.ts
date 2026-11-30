import { Bus } from '@comunica/core';
import type { Expression } from '@comunica/types';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import {
  IntegerLiteral,
  isExpressionError,
  NamedNode,
  StringLiteral,
  Variable,
} from '@comunica/utils-expression-evaluator';
import { getMockInternalEvaluator } from '@comunica/utils-jest';
import { DataFactory } from 'rdf-data-factory';
import { ActorFunctionFactoryExpressionRmlToLiteral, ExpressionFunctionRmlToLiteral } from '../lib';

const DF = new DataFactory();
const BF = new BindingsFactory(DF);
const XSD = 'http://www.w3.org/2001/XMLSchema#';

describe('ActorFunctionFactoryExpressionRmlToLiteral', () => {
  let toLiteral: ExpressionFunctionRmlToLiteral;
  const exprEval = getMockInternalEvaluator();
  const mapping = BF.bindings([[ DF.variable('age'), DF.literal('42', DF.namedNode(`${XSD}integer`)) ]]);

  async function apply(args: Expression[]): Promise<Expression> {
    return toLiteral.apply({ args, mapping, exprEval });
  }

  beforeEach(async() => {
    const actor = new ActorFunctionFactoryExpressionRmlToLiteral({ name: 'actor', bus: new Bus({ name: 'bus' }) });
    toLiteral = <ExpressionFunctionRmlToLiteral> await actor.run(<any> { functionName: 'internal://rml/to-literal' });
  });

  it('should be created for its function name', () => {
    expect(toLiteral).toBeInstanceOf(ExpressionFunctionRmlToLiteral);
  });

  it('should join the string values of the parts into a string', async() => {
    await expect(apply([ new NamedNode(`${XSD}string`), new StringLiteral('age '), new Variable('?age') ]))
      .resolves.toEqual(new StringLiteral('age 42'));
  });

  it('should give the literal the typed value of its datatype', async() => {
    const literal = await apply([ new NamedNode(`${XSD}integer`), new Variable('?age'), new StringLiteral('0') ]);
    expect(literal).toBeInstanceOf(IntegerLiteral);
    expect((<IntegerLiteral> literal).typedValue).toBe(420);
  });

  it('should give an expression error on a reference without value', async() => {
    const error = await apply([ new NamedNode(`${XSD}string`), new Variable('?missing') ])
      .catch((thrown: Error) => thrown);
    expect(isExpressionError(<Error> error)).toBe(true);
  });
});
