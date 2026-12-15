import { Bus } from '@comunica/core';
import type { Expression, IInternalEvaluator } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import { isExpressionError, NamedNode, StringLiteral, Variable } from '@comunica/utils-expression-evaluator';
import { getMockInternalEvaluator } from '@comunica/utils-jest';
import { IRI_VALUE_ENCODINGS, isShapedExpressionFunction } from '@comunica/utils-mapping';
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
    bindings = mapping,
  ): Promise<Expression> {
    const args = [ baseIRI, new StringLiteral(encoding), ...parts ];
    return templateIri.apply({ args, mapping: bindings, exprEval: evaluator });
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
      await expect(apply([ new StringLiteral(''), new Variable('?id') ], exprEval, encoding, unencodedMapping))
        .resolves.toEqual(new NamedNode('http://example.org/a/b'));
    }
  });

  it('should check the result as an IRI with unencoded-iri, and as a URI with unencoded-uri', async() => {
    const unencodedMapping = BF.bindings([[ DF.variable('id'), DF.literal('http://example.org/Zoë') ]]);
    const applyUnencoded = (encoding: string): Promise<Expression> =>
      apply([ new StringLiteral('http://base.org/'), new Variable('?id') ], exprEval, encoding, unencodedMapping);
    await expect(applyUnencoded('unencoded-iri')).resolves.toEqual(new NamedNode('http://example.org/Zoë'));
    await expect(applyUnencoded('unencoded-uri'))
      .rejects.toThrow(`The mapping generates the invalid URI 'http://example.org/Zoë'`);
  });

  it('should fail the query on an unknown encoding, also one that objects inherit', async() => {
    for (const encoding of [ 'IRI', 'none', 'toString' ]) {
      await expect(apply([ new StringLiteral(''), new Variable('?id') ], exprEval, encoding))
        .rejects.toThrow(`The IRI encoding '${encoding}' is not one of iri, uri, unencoded-iri, unencoded-uri, unsafe`);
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
        .toThrow(`The mapping generates the invalid IRI 'http://example.org/a b'`);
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
        .toThrow(`The mapping generates the invalid URI 'http://example.org/Zoë'`);
      expect(() => ExpressionFunctionMappingToIri.toIri('Zoë', 'http://base.org/', 'URI'))
        .toThrow(`The mapping generates the invalid URI 'http://base.org/Zoë'`);
    });

    it('should keep an unchecked value with a scheme, and prepend the base IRI to one without', () => {
      expect(ExpressionFunctionMappingToIri.toIri('http://example.org/a b', 'http://base.org/', undefined))
        .toBe('http://example.org/a b');
      expect(ExpressionFunctionMappingToIri.toIri('a b', 'http://base.org/', undefined)).toBe('http://base.org/a b');
    });
  });

  describe('describeCallShape', () => {
    const AF = new AlgebraFactory(DF);
    const id = AF.createTermExpression(DF.variable('id'));
    const text = (value: string): Algebra.Expression => AF.createTermExpression(DF.literal(value));
    const base = text('http://base.org/');
    const stringOfId = AF.createOperatorExpression('str', [ id ]);
    const iriSafeId = AF.createNamedExpression(DF.namedNode('internal://mapping/iri-safe'), [ id ]);
    const iriEncodedHole = { text: iriSafeId, characterClass: IRI_VALUE_ENCODINGS.iri.encodedCharacterClass };

    /**
     * Describe the IRI of a call with the base IRI http://base.org/.
     * @param encoding The name of the encoding.
     * @param parts The parts of the value.
     * @return The parts of the shape of the IRI, or undefined if it has no shape.
     */
    function describeParts(encoding: string, ...parts: Algebra.Expression[]): unknown {
      const termShape = templateIri.describeCallShape([ base, text(encoding), ...parts ], AF);
      expect(termShape?.termType ?? 'NamedNode').toBe('NamedNode');
      return termShape?.parts;
    }

    it('should declare the shape of the IRIs of its calls', () => {
      expect(isShapedExpressionFunction(templateIri)).toBe(true);
    });

    it('should describe an encoded referenced value as a hole of the characters of its encoding', () => {
      expect(describeParts('iri', text('http://example.org/stop/'), id, text('/'), id))
        .toEqual([ 'http://example.org/stop/', iriEncodedHole, '/', iriEncodedHole ]);
    });

    it('should describe a value in the uri encoding as a hole without text, as no expression encodes like it', () => {
      expect(describeParts('uri', text('http://example.org/stop/'), id))
        .toEqual([ 'http://example.org/stop/', { characterClass: IRI_VALUE_ENCODINGS.uri.encodedCharacterClass }]);
    });

    it('should describe a referenced value that is not encoded as a hole of its string value', () => {
      for (const encoding of [ 'unencoded-iri', 'unencoded-uri', 'unsafe' ]) {
        expect(describeParts(encoding, text('http://example.org/stop/'), id))
          .toEqual([ 'http://example.org/stop/', { text: stringOfId }]);
      }
    });

    it('should describe a part that is no variable as a hole of its string value, whatever the encoding', () => {
      expect(describeParts('iri', text('http://example.org/'), stringOfId))
        .toEqual([ 'http://example.org/', { text: AF.createOperatorExpression('str', [ stringOfId ]) }]);
    });

    it('should prepend the base IRI to a value that never has a scheme', () => {
      expect(describeParts('iri', text('stop/'), id)).toEqual([ 'http://base.org/stop/', iriEncodedHole ]);
      expect(describeParts('unsafe', text('stop'))).toEqual([ 'http://base.org/stop' ]);
      expect(describeParts('unsafe')).toEqual([ 'http://base.org/' ]);
      // Which is what the call gives: the base IRI, and the encoded value after the fixed text
      expect(ExpressionFunctionMappingToIri.toIri('stop/a%20b', 'http://base.org/', 'IRI'))
        .toBe('http://base.org/stop/a%20b');
    });

    it('should describe no shape if a referenced value decides if the value has a scheme', () => {
      expect(describeParts('unencoded-iri', id)).toBeUndefined();
      expect(describeParts('unencoded-iri', text('urn'), id)).toBeUndefined();
      // Which the call shows: the value is the IRI with a scheme, and follows the base IRI without
      expect(ExpressionFunctionMappingToIri.toIri('urn:a', 'http://base.org/', 'IRI')).toBe('urn:a');
      expect(ExpressionFunctionMappingToIri.toIri('urna', 'http://base.org/', 'IRI')).toBe('http://base.org/urna');
    });

    it('should describe no shape if the base IRI or the encoding is no constant, or no encoding', () => {
      expect(templateIri.describeCallShape([ id, text('iri'), text('http://example.org/') ], AF)).toBeUndefined();
      expect(templateIri.describeCallShape([ base, id, text('http://example.org/') ], AF)).toBeUndefined();
      expect(describeParts('toString', text('http://example.org/'))).toBeUndefined();
    });
  });
});
