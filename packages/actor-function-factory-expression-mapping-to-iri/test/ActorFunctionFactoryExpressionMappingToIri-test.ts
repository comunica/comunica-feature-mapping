import { Bus } from '@comunica/core';
import type { Expression, IInternalEvaluator } from '@comunica/types';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import { isExpressionError, NamedNode, StringLiteral, Variable } from '@comunica/utils-expression-evaluator';
import { getMockInternalEvaluator } from '@comunica/utils-jest';
import { DataFactory } from 'rdf-data-factory';
import { ActorFunctionFactoryExpressionMappingToIri, ExpressionFunctionMappingToIri } from '../lib';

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

  it('should fail the query on a non-ASCII fixed text with the uri encoding', async() => {
    const parts = [ new StringLiteral(''), new StringLiteral('http://example.org/é/'), new Variable('?id') ];
    await expect(apply(parts, exprEval, 'uri'))
      .rejects.toThrow(`The mapping generates the invalid URI 'http://example.org/é/a%20b%2F%C3%A9'`);
  });

  it('should insert the values of references as is with the unencoded encodings', async() => {
    const unencodedMapping = BF.bindings([[ DF.variable('id'), DF.literal('http://example.org/a/b') ]]);
    for (const encoding of [ 'unencoded-iri', 'unencoded-uri' ]) {
      await expect(templateIri.apply({
        args: [ new StringLiteral(''), new StringLiteral(encoding), new Variable('?id') ],
        mapping: unencodedMapping,
        exprEval,
      })).resolves.toEqual(new NamedNode('http://example.org/a/b'));
    }
  });

  it('should check the result as an IRI with unencoded-iri, and as a URI with unencoded-uri', async() => {
    const unencodedMapping = BF.bindings([[ DF.variable('id'), DF.literal('http://example.org/Zoë') ]]);
    const applyUnencoded = (encoding: string): Promise<Expression> => templateIri.apply({
      args: [ new StringLiteral('http://base.org/'), new StringLiteral(encoding), new Variable('?id') ],
      mapping: unencodedMapping,
      exprEval,
    });
    await expect(applyUnencoded('unencoded-iri')).resolves.toEqual(new NamedNode('http://example.org/Zoë'));
    await expect(applyUnencoded('unencoded-uri'))
      .rejects.toThrow(`The mapping generates the invalid URI 'http://base.org/http://example.org/Zoë'`);
  });

  it('should fail the query on an unknown encoding, also one that objects inherit', async() => {
    for (const encoding of [ 'IRI', 'none', 'toString' ]) {
      await expect(apply([ new StringLiteral(''), new Variable('?id') ], exprEval, encoding))
        .rejects.toThrow(`The IRI encoding '${encoding}' is not iri, uri, unencoded-iri, unencoded-uri or unsafe`);
    }
  });

  it('should prepend the base IRI to a relative IRI', async() => {
    await expect(apply([ new StringLiteral('http://base.org/'), new StringLiteral('person') ]))
      .resolves.toEqual(new NamedNode('http://base.org/person'));
  });

  it('should neither encode nor check the values of references with the unsafe encoding', async() => {
    await expect(apply([
      new StringLiteral('http://base.org/'),
      new StringLiteral('person/'),
      new Variable('?id'),
    ], exprEval, 'unsafe')).resolves.toEqual(new NamedNode('http://base.org/person/a b/é'));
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
      expect(ExpressionFunctionMappingToIri.toIri('http://example.org/a', 'http://base.org/', 'IRI')).toBe('http://example.org/a');
    });

    it('should fail the query on a relative IRI without base IRI', () => {
      expect(() => ExpressionFunctionMappingToIri.toIri('a', '', 'IRI')).toThrow(`The mapping generates the invalid IRI 'a'`);
    });

    it('should prepend the base IRI to a relative IRI, instead of resolving it', () => {
      expect(ExpressionFunctionMappingToIri.toIri('../a', 'http://base.org/b/', 'IRI')).toBe('http://base.org/b/../a');
      expect(ExpressionFunctionMappingToIri.toIri('/a', 'http://base.org/b/', 'IRI')).toBe('http://base.org/b//a');
    });

    it('should fail the query on a value that is not a valid IRI with the base IRI either', () => {
      expect(() => ExpressionFunctionMappingToIri.toIri('http://example.org/a b', 'http://base.org/', 'IRI'))
        .toThrow(`The mapping generates the invalid IRI 'http://base.org/http://example.org/a b'`);
    });

    it('should keep a valid URI, and prepend the base IRI to a relative one', () => {
      expect(ExpressionFunctionMappingToIri.toIri('http://example.org/a%C3%A9?b#c', 'http://base.org/', 'URI'))
        .toBe('http://example.org/a%C3%A9?b#c');
      expect(ExpressionFunctionMappingToIri.toIri('a', 'http://base.org/', 'URI')).toBe('http://base.org/a');
    });

    it('should fail the query on a valid IRI that is not a valid URI, with the base IRI either', () => {
      expect(ExpressionFunctionMappingToIri.toIri('http://example.org/Zoë', 'http://base.org/', 'IRI'))
        .toBe('http://example.org/Zoë');
      expect(() => ExpressionFunctionMappingToIri.toIri('http://example.org/Zoë', 'http://base.org/', 'URI'))
        .toThrow(`The mapping generates the invalid URI 'http://base.org/http://example.org/Zoë'`);
      expect(() => ExpressionFunctionMappingToIri.toIri('Zoë', 'http://base.org/', 'URI'))
        .toThrow(`The mapping generates the invalid URI 'http://base.org/Zoë'`);
    });

    it('should keep an unchecked value with a scheme, and prepend the base IRI to one without', () => {
      expect(ExpressionFunctionMappingToIri.toIri('http://example.org/a b', 'http://base.org/', undefined))
        .toBe('http://example.org/a b');
      expect(ExpressionFunctionMappingToIri.toIri('a b', 'http://base.org/', undefined)).toBe('http://base.org/a b');
    });
  });
});
