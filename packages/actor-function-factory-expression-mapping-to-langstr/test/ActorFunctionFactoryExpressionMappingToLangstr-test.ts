import { Bus } from '@comunica/core';
import type { Expression, IInternalEvaluator } from '@comunica/types';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import { isExpressionError, LangStringLiteral, StringLiteral, Variable } from '@comunica/utils-expression-evaluator';
import { getMockInternalEvaluator } from '@comunica/utils-jest';
import { isShapedExpressionFunction } from '@comunica/utils-mapping';
import { DataFactory } from 'rdf-data-factory';
import { ActorFunctionFactoryExpressionMappingToLangstr, ExpressionFunctionMappingToLangstr } from '../lib';

const DF = new DataFactory();
const BF = new BindingsFactory(DF);

describe('ActorFunctionFactoryExpressionMappingToLangstr', () => {
  let toLangstr: ExpressionFunctionMappingToLangstr;
  const exprEval = getMockInternalEvaluator();
  const mapping = BF.bindings([
    [ DF.variable('name'), DF.literal('Zoë') ],
    [ DF.variable('language'), DF.literal('NL-be') ],
    [ DF.variable('invalid'), DF.literal('a b') ],
  ]);

  async function apply(args: Expression[]): Promise<Expression> {
    return toLangstr.apply({ args, mapping, exprEval });
  }

  beforeEach(async() => {
    const actor = new ActorFunctionFactoryExpressionMappingToLangstr({ name: 'actor', bus: new Bus({ name: 'bus' }) });
    toLangstr = <ExpressionFunctionMappingToLangstr> await actor.run(<any> { functionName: 'internal://mapping/to-langstr' });
  });

  it('should be created for its function name', () => {
    expect(toLangstr).toBeInstanceOf(ExpressionFunctionMappingToLangstr);
  });

  it('should join the string values of the parts, tagged with the lower-cased language', async() => {
    await expect(apply([ new Variable('?language'), new StringLiteral('Hallo '), new Variable('?name') ]))
      .resolves.toEqual(new LangStringLiteral('Hallo Zoë', 'nl-be'));
  });

  it('should lower-case a constant language tag', async() => {
    await expect(apply([ new StringLiteral('EN'), new Variable('?name') ]))
      .resolves.toEqual(new LangStringLiteral('Zoë', 'en'));
  });

  it('should evaluate the language tag with an evaluator that can not read terms directly', async() => {
    const evaluator = <IInternalEvaluator> <unknown> {
      evaluatorExpressionEvaluation: async(expression: Expression) => expression,
    };
    const args = [ new StringLiteral('en'), new StringLiteral('Hi') ];
    await expect(toLangstr.apply({ args, mapping, exprEval: evaluator }))
      .resolves.toEqual(new LangStringLiteral('Hi', 'en'));
  });

  it('should fail the query on a generated language tag that is not well-formed', async() => {
    const error = await apply([ new Variable('?invalid'), new Variable('?name') ]).catch((thrown: Error) => thrown);
    expect(error).toEqual(new Error(`The mapping generates the language tag 'a b', which is not well-formed`));
    expect(isExpressionError(<Error> error)).toBe(false);
  });

  it('should give an expression error on a reference without value', async() => {
    const error = await apply([ new StringLiteral('en'), new Variable('?missing') ]).catch((thrown: Error) => thrown);
    expect(isExpressionError(<Error> error)).toBe(true);
  });

  describe('describeCallShape', () => {
    const AF = new AlgebraFactory(DF);
    const name = AF.createTermExpression(DF.variable('name'));
    const langString = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#langString';
    const nameHole = { text: AF.createOperatorExpression('str', [ name ]) };

    it('should declare the shape of the literals of its calls', () => {
      expect(isShapedExpressionFunction(toLangstr)).toBe(true);
    });

    it('should describe a language-tagged string of its constant language in lowercase', () => {
      const parts = [ AF.createTermExpression(DF.literal('Dr. ')), name ];
      expect(toLangstr.describeCallShape([ AF.createTermExpression(DF.literal('NL-be')), ...parts ], AF))
        .toEqual({ termType: 'Literal', datatype: langString, language: 'nl-be', parts: [ 'Dr. ', nameHole ]});
    });

    it('should describe a language-tagged string of an unknown language if the language is no constant', () => {
      expect(toLangstr.describeCallShape([ AF.createTermExpression(DF.variable('language')), name ], AF))
        .toEqual({ termType: 'Literal', datatype: langString, language: undefined, parts: [ nameHole ]});
    });
  });
});
