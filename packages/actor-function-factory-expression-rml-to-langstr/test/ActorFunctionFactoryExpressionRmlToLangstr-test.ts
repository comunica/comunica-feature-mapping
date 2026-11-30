import { Bus } from '@comunica/core';
import type { Expression } from '@comunica/types';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import { isExpressionError, LangStringLiteral, StringLiteral, Variable } from '@comunica/utils-expression-evaluator';
import { getMockInternalEvaluator } from '@comunica/utils-jest';
import { DataFactory } from 'rdf-data-factory';
import { ActorFunctionFactoryExpressionRmlToLangstr, ExpressionFunctionRmlToLangstr } from '../lib';

const DF = new DataFactory();
const BF = new BindingsFactory(DF);

describe('ActorFunctionFactoryExpressionRmlToLangstr', () => {
  let toLangstr: ExpressionFunctionRmlToLangstr;
  const exprEval = getMockInternalEvaluator();
  const mapping = BF.bindings([
    [ DF.variable('name'), DF.literal('Zoë') ],
    [ DF.variable('language'), DF.literal('NL-be') ],
  ]);

  async function apply(args: Expression[]): Promise<Expression> {
    return toLangstr.apply({ args, mapping, exprEval });
  }

  beforeEach(async() => {
    const actor = new ActorFunctionFactoryExpressionRmlToLangstr({ name: 'actor', bus: new Bus({ name: 'bus' }) });
    toLangstr = <ExpressionFunctionRmlToLangstr> await actor.run(<any> { functionName: 'internal://rml/to-langstr' });
  });

  it('should be created for its function name', () => {
    expect(toLangstr).toBeInstanceOf(ExpressionFunctionRmlToLangstr);
  });

  it('should join the string values of the parts, tagged with the lower-cased language', async() => {
    await expect(apply([ new Variable('?language'), new StringLiteral('Hallo '), new Variable('?name') ]))
      .resolves.toEqual(new LangStringLiteral('Hallo Zoë', 'nl-be'));
  });

  it('should fail the query on a language tag that is not well-formed', async() => {
    const error = await apply([ new StringLiteral('a b'), new Variable('?name') ]).catch((thrown: Error) => thrown);
    expect(error).toEqual(new Error(`The RML mapping generates the language tag 'a b', which is not well-formed`));
    expect(isExpressionError(<Error> error)).toBe(false);
  });

  it('should give an expression error on a reference without value', async() => {
    const error = await apply([ new StringLiteral('en'), new Variable('?missing') ]).catch((thrown: Error) => thrown);
    expect(isExpressionError(<Error> error)).toBe(true);
  });
});
