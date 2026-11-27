import { Bus } from '@comunica/core';
import type { Expression, IInternalEvaluator } from '@comunica/types';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import { isExpressionError, NamedNode, StringLiteral, Variable } from '@comunica/utils-expression-evaluator';
import { getMockInternalEvaluator } from '@comunica/utils-jest';
import { DataFactory } from 'rdf-data-factory';
import { ActorFunctionFactoryExpressionRmlTemplateIri, ExpressionFunctionRmlTemplateIri } from '../lib';

const DF = new DataFactory();
const BF = new BindingsFactory(DF);

describe('ActorFunctionFactoryExpressionRmlTemplateIri', () => {
  let templateIri: ExpressionFunctionRmlTemplateIri;
  const exprEval = getMockInternalEvaluator();
  const mapping = BF.bindings([[ DF.variable('id'), DF.literal('a b/é') ]]);

  async function apply(args: Expression[], evaluator: IInternalEvaluator = exprEval): Promise<Expression> {
    return templateIri.apply({ args, mapping, exprEval: evaluator });
  }

  beforeEach(async() => {
    const actor = new ActorFunctionFactoryExpressionRmlTemplateIri({ name: 'actor', bus: new Bus({ name: 'bus' }) });
    templateIri = <ExpressionFunctionRmlTemplateIri> await actor
      .run(<any> { functionName: 'internal://rml/template-iri' });
  });

  it('should be created for its function name', () => {
    expect(templateIri).toBeInstanceOf(ExpressionFunctionRmlTemplateIri);
  });

  it('should join fixed texts with the encoded values of references', async() => {
    await expect(apply([
      new StringLiteral(''),
      new StringLiteral('http://example.org/person/'),
      new Variable('?id'),
      new StringLiteral('/home'),
    ])).resolves.toEqual(new NamedNode('http://example.org/person/a%20b%2Fé/home'));
  });

  it('should resolve a relative IRI against the base IRI', async() => {
    await expect(apply([ new StringLiteral('http://base.org/'), new StringLiteral('person') ]))
      .resolves.toEqual(new NamedNode('http://base.org/person'));
  });

  it('should evaluate the parts with an evaluator that can not read terms and variables directly', async() => {
    const evaluator = <IInternalEvaluator> <unknown> {
      evaluatorExpressionEvaluation: jest.fn(async(expression: Expression) =>
        (expression instanceof Variable ? new StringLiteral('1') : expression)),
    };
    await expect(apply([
      new StringLiteral(''),
      new StringLiteral('http://example.org/'),
      new Variable('?id'),
    ], evaluator)).resolves.toEqual(new NamedNode('http://example.org/1'));
  });

  it('should give an expression error on a reference without value', async() => {
    const error = await apply([ new StringLiteral(''), new Variable('?missing') ])
      .catch((thrown: Error) => thrown);
    expect(isExpressionError(<Error> error)).toBe(true);
  });

  it('should fail the query on an invalid IRI', async() => {
    const error = await apply([ new StringLiteral(''), new StringLiteral('http://example.org/a b') ])
      .catch((thrown: Error) => thrown);
    expect(error).toEqual(new Error(`The RML mapping generates the invalid IRI 'http://example.org/a b'`));
    expect(isExpressionError(<Error> error)).toBe(false);
  });
});
