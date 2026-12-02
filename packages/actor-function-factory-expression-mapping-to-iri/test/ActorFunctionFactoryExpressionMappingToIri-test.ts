import { Bus } from '@comunica/core';
import type { Expression, IInternalEvaluator } from '@comunica/types';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import { isExpressionError, NamedNode, StringLiteral, Variable } from '@comunica/utils-expression-evaluator';
import { getMockInternalEvaluator } from '@comunica/utils-jest';
import { DataFactory } from 'rdf-data-factory';
import {
  ActorFunctionFactoryExpressionMappingToIri,
  encodeForIri,
  encodeForUri,
  ExpressionFunctionMappingToIri,
} from '../lib';

const DF = new DataFactory();
const BF = new BindingsFactory(DF);

describe('ActorFunctionFactoryExpressionMappingToIri', () => {
  let templateIri: ExpressionFunctionMappingToIri;
  const exprEval = getMockInternalEvaluator();
  const mapping = BF.bindings([[ DF.variable('id'), DF.literal('a b/é') ]]);

  async function apply(
    [ baseIRI, ...parts ]: Expression[],
    evaluator: IInternalEvaluator = exprEval,
    encoding = 'iri',
  ): Promise<Expression> {
    const args = [ baseIRI, new StringLiteral(encoding), ...parts ];
    return templateIri.apply({ args, mapping, exprEval: evaluator });
  }

  beforeEach(async() => {
    const actor = new ActorFunctionFactoryExpressionMappingToIri({ name: 'actor', bus: new Bus({ name: 'bus' }) });
    templateIri = <ExpressionFunctionMappingToIri> await actor
      .run(<any> { functionName: 'internal://mapping/to-iri' });
  });

  it('should be created for its function name', () => {
    expect(templateIri).toBeInstanceOf(ExpressionFunctionMappingToIri);
  });

  it('should join fixed texts with the encoded values of references', async() => {
    await expect(apply([
      new StringLiteral(''),
      new StringLiteral('http://example.org/person/'),
      new Variable('?id'),
      new StringLiteral('/home'),
    ])).resolves.toEqual(new NamedNode('http://example.org/person/a%20b%2Fé/home'));
  });

  it('should encode the values of references as ENCODE_FOR_URI with the uri encoding', async() => {
    await expect(apply([
      new StringLiteral(''),
      new StringLiteral('http://example.org/person/'),
      new Variable('?id'),
    ], exprEval, 'uri')).resolves.toEqual(new NamedNode('http://example.org/person/a%20b%2F%C3%A9'));
  });

  it('should insert the values of references as is with the none encoding', async() => {
    const noneMapping = BF.bindings([[ DF.variable('id'), DF.literal('http://example.org/a/b') ]]);
    await expect(templateIri.apply({
      args: [ new StringLiteral(''), new StringLiteral('none'), new Variable('?id') ],
      mapping: noneMapping,
      exprEval,
    })).resolves.toEqual(new NamedNode('http://example.org/a/b'));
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
    expect(error).toEqual(new Error(`The mapping generates the invalid IRI 'http://example.org/a b'`));
    expect(isExpressionError(<Error> error)).toBe(false);
  });

  it('should insert the value of a nested expression as is', async() => {
    const evaluator = <IInternalEvaluator> <unknown> {
      evaluateDirectly: () => undefined,
      evaluatorExpressionEvaluation: async() => new StringLiteral('http://example.org/a/b'),
    };
    await expect(apply([ new StringLiteral(''), <Expression> { expressionType: 'operator' } ], evaluator))
      .resolves.toEqual(new NamedNode('http://example.org/a/b'));
  });

  describe('toIri', () => {
    it('should keep an absolute IRI', () => {
      expect(ExpressionFunctionMappingToIri.toIri('http://example.org/a', 'http://base.org/')).toBe('http://example.org/a');
    });

    it('should fail the query on a relative IRI without base IRI', () => {
      expect(() => ExpressionFunctionMappingToIri.toIri('a', ''))
        .toThrow(`The mapping generates the relative IRI 'a', which requires a base IRI`);
    });
  });

  describe('encodeForIri', () => {
    it('should percent-encode reserved characters, and keep unreserved and non-ASCII characters', () => {
      expect(encodeForIri('Zoë Krüger/a-b_c.d~e?(1)')).toBe('Zoë%20Krüger%2Fa-b_c.d~e%3F%281%29');
      expect(encodeForIri('a b c')).toBe('a%20b%20c');
    });
  });

  describe('encodeForUri', () => {
    it('should percent-encode everything but unreserved ASCII characters', () => {
      expect(encodeForUri('Zoë a/b!\'()*-_.~')).toBe('Zo%C3%AB%20a%2Fb%21%27%28%29%2A-_.~');
    });

    it('should encode a lone surrogate as the replacement character, as encodeForIri does', () => {
      expect(encodeForUri('a\uD800')).toBe('a%EF%BF%BD');
      expect(encodeForIri('a\uD800')).toBe('a%EF%BF%BD');
    });
  });
});
