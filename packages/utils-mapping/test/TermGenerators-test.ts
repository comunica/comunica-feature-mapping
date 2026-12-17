import type * as RDF from '@rdfjs/types';
import { RDF_LANG_STRING } from '@traqula/algebra-rml-alpha';
import type { Algebra } from '@traqula/algebra-transformations-1-2';
import { AlgebraFactory } from '@traqula/algebra-transformations-1-2';
import {
  datatypeInteger,
  datatypeString,
  DF,
  FUNCTION_MAPPING_IRI_SAFE,
  FUNCTION_MAPPING_TO_IRI,
  FUNCTION_MAPPING_TO_LANGSTR,
  FUNCTION_MAPPING_TO_LITERAL,
  generateTerm,
  getConstantGeneratedTerm,
  getStringValue,
  getTermGenerator,
  getToIriPartText,
  IRI_VALUE_ENCODINGS,
  isOpaqueValuePart,
  pairPartsOfSameTerms,
  createPartTextExpression,
  solveStringValuesGeneratingTerm,
  xsd,
} from '../lib';

const AF = new AlgebraFactory(DF);
const a = DF.variable('a');
const b = DF.variable('b');

/**
 * Create a call of a mapping function.
 * @param name The name of the function.
 * @param args Its arguments: a string is a literal, a term or expression is itself.
 * @return The call.
 */
function call(name: string, ...args: (string | RDF.Term | Algebra.Expression)[]): Algebra.Expression {
  return AF.createNamedExpression(DF.namedNode(name), args.map((argument) => {
    if (typeof argument === 'string') {
      return AF.createTermExpression(DF.literal(argument));
    }
    return 'termType' in argument ? AF.createTermExpression(argument) : argument;
  }));
}

/**
 * Create a call of to-iri with the base IRI http://base.org/.
 * @param encoding The encoding of the referenced values.
 * @param parts The parts of the template.
 * @return The call.
 */
function toIri(encoding: string, ...parts: (string | RDF.Term | Algebra.Expression)[]): Algebra.Expression {
  return call(FUNCTION_MAPPING_TO_IRI, 'http://base.org/', encoding, ...parts);
}

/**
 * Solve the string values of the variables of a term generator that generate a term.
 * @param expression The call of the term generator.
 * @param term The term.
 * @return The solutions, as objects.
 */
function solve(expression: Algebra.Expression, term: RDF.Term): Record<string, string>[] {
  return solveStringValuesGeneratingTerm(getTermGenerator(expression)!, term).map(Object.fromEntries);
}

describe('TermGenerators', () => {
  describe('getTermGenerator', () => {
    it('reads a call as its constants, and its fixed text, merged where adjacent, and variables as its parts', () => {
      expect(getTermGenerator(toIri('iri', 'http://ex.org/', a, '/', DF.namedNode('ex:c'), ''))).toEqual({
        kind: 'iri',
        baseIri: 'http://base.org/',
        encoding: IRI_VALUE_ENCODINGS.iri,
        parts: [ 'http://ex.org/', a, '/ex:c' ],
      });
      expect(getTermGenerator(call(FUNCTION_MAPPING_TO_LITERAL, datatypeString, a)))
        .toEqual({ kind: 'literal', datatype: datatypeString.value, parts: [ a ]});
      expect(getTermGenerator(call(FUNCTION_MAPPING_TO_LANGSTR, 'en', 'x', a)))
        .toEqual({ kind: 'langString', language: 'en', parts: [ 'x', a ]});
    });

    it('reads any other part as an opaque part, such as a nested call or a constant without string value', () => {
      const nested = call(FUNCTION_MAPPING_IRI_SAFE, a);
      const blankNode = AF.createTermExpression(DF.blankNode());
      expect(getTermGenerator(toIri('iri', 'http://ex.org/', nested, '/', blankNode))?.parts)
        .toEqual([ 'http://ex.org/', { expression: nested }, '/', { expression: blankNode }]);
      expect(getTermGenerator(call(FUNCTION_MAPPING_TO_LITERAL, datatypeString, nested))?.parts)
        .toEqual([{ expression: nested }]);
      expect(getTermGenerator(call(FUNCTION_MAPPING_TO_LANGSTR, 'en', nested))?.parts)
        .toEqual([{ expression: nested }]);
    });

    it('tells opaque parts apart from fixed text and variables', () => {
      expect([ 'a', a, { expression: AF.createTermExpression(a) }].map(isOpaqueValuePart))
        .toEqual([ false, false, true ]);
    });

    it('reads no other expression, and no call whose constants are no constants', () => {
      expect(getTermGenerator(AF.createTermExpression(a))).toBeUndefined();
      expect(getTermGenerator(call(FUNCTION_MAPPING_IRI_SAFE, a))).toBeUndefined();
      expect(getTermGenerator(toIri('constructor', a))).toBeUndefined();
      expect(getTermGenerator(toIri(<any> a, a))).toBeUndefined();
      expect(getTermGenerator(call(FUNCTION_MAPPING_TO_IRI, a, 'iri', a))).toBeUndefined();
      expect(getTermGenerator(call(FUNCTION_MAPPING_TO_IRI))).toBeUndefined();
      expect(getTermGenerator(call(FUNCTION_MAPPING_TO_LITERAL, a, a))).toBeUndefined();
      expect(getTermGenerator(call(FUNCTION_MAPPING_TO_LANGSTR, a, a))).toBeUndefined();
    });
  });

  describe('generateTerm', () => {
    it('generates the term of a value, or none where the function fails the query', () => {
      const integer = getTermGenerator(call(FUNCTION_MAPPING_TO_LITERAL, datatypeInteger, a))!;
      expect(generateTerm(integer, '02')).toEqual(DF.literal('02', datatypeInteger));
      expect(generateTerm(integer, 'x')).toBeUndefined();
      expect(generateTerm(getTermGenerator(call(FUNCTION_MAPPING_TO_LITERAL, RDF_LANG_STRING, a))!, 'x'))
        .toBeUndefined();
      expect(generateTerm(getTermGenerator(call(FUNCTION_MAPPING_TO_LANGSTR, 'EN', a))!, 'x'))
        .toEqual(DF.literal('x', 'en'));
      expect(generateTerm(getTermGenerator(call(FUNCTION_MAPPING_TO_LANGSTR, 'not a tag', a))!, 'x')).toBeUndefined();
      expect(generateTerm(getTermGenerator(toIri('iri', a))!, '1')).toEqual(DF.namedNode('http://base.org/1'));
      expect(generateTerm(getTermGenerator(toIri('iri', a))!, 'http://ex.org/a b')).toBeUndefined();
    });
  });

  describe('getStringValue', () => {
    it('reads the value of an IRI and the lexical form of a literal, and nothing of another term', () => {
      expect(getStringValue(DF.namedNode('ex:a'))).toBe('ex:a');
      expect(getStringValue(DF.literal('a b', 'en'))).toBe('a b');
      expect(getStringValue(DF.literal('2020-01-01T00:00:00.000Z', DF.namedNode(`${xsd}dateTime`))))
        .toBe('2020-01-01T00:00:00.000Z');
      expect(getStringValue(DF.blankNode())).toBeUndefined();
      expect(getStringValue(a)).toBeUndefined();
    });
  });

  describe('getConstantGeneratedTerm', () => {
    it('generates the term of a call of fixed text only, unless the function fails the query on it', () => {
      expect(getConstantGeneratedTerm(toIri('iri', 'http://ex.org/', 'a%20b'))).toEqual(DF.namedNode('http://ex.org/a%20b'));
      expect(getConstantGeneratedTerm(toIri('unencoded-iri', 'http://ex.org/a b'))).toBeUndefined();
      expect(getConstantGeneratedTerm(toIri('iri', 'http://ex.org/', a))).toBeUndefined();
      expect(getConstantGeneratedTerm(AF.createTermExpression(a))).toBeUndefined();
    });
  });

  describe('getToIriPartText', () => {
    it('encodes the string value of an IRI or literal as the call encodes a part', () => {
      const literal = DF.literal('a b', 'en');
      expect(getToIriPartText(<Algebra.NamedExpression> toIri('iri', a), literal)).toBe('a%20b');
      expect(getToIriPartText(<Algebra.NamedExpression> toIri('unsafe', a), DF.namedNode('ex:a b'))).toBe('ex:a b');
    });

    it('has no text for another term, or for a call without a known encoding', () => {
      expect(getToIriPartText(<Algebra.NamedExpression> toIri('iri', a), DF.blankNode())).toBeUndefined();
      expect(getToIriPartText(<Algebra.NamedExpression> toIri('unknown', a), DF.literal('a'))).toBeUndefined();
      expect(getToIriPartText(<Algebra.NamedExpression> toIri(<any> a, a), DF.literal('a'))).toBeUndefined();
      expect(getToIriPartText(<Algebra.NamedExpression> call(FUNCTION_MAPPING_TO_IRI, 'ex:'), DF.literal('a')))
        .toBeUndefined();
    });
  });

  describe('solveStringValuesGeneratingTerm', () => {
    it('solves the referenced value of a template, or finds that none generates the term', () => {
      const stops = toIri('iri', 'http://ex.org/stops/', a);
      expect(solve(stops, DF.namedNode('http://ex.org/stops/4__1'))).toEqual([{ a: '4__1' }]);
      expect(solve(stops, DF.namedNode('http://ex.org/stops/'))).toEqual([{ a: '' }]);
      expect(solve(stops, DF.namedNode('http://ex.org/routes/1'))).toEqual([]);
      expect(solve(stops, DF.namedNode('http://ex'))).toEqual([]);
      expect(solve(stops, DF.literal('http://ex.org/stops/1'))).toEqual([]);
    });

    it('decodes a referenced value, and finds none for a text the encoding never gives', () => {
      const stops = toIri('iri', 'http://ex.org/stops/', a);
      expect(solve(stops, DF.namedNode('http://ex.org/stops/Zoë%20K%2F1'))).toEqual([{ a: 'Zoë K/1' }]);
      expect(solve(stops, DF.namedNode('http://ex.org/stops/a/b'))).toEqual([]);
      expect(solve(stops, DF.namedNode('http://ex.org/stops/%2f'))).toEqual([]);
      expect(solve(toIri('uri', 'http://ex.org/', a), DF.namedNode('http://ex.org/Zo%C3%AB'))).toEqual([{ a: 'Zoë' }]);
      expect(solve(toIri('iri', 'http://ex.org/', a, '/'), DF.namedNode('http://ex.org/\u{1F600}/')))
        .toEqual([{ a: '\u{1F600}' }]);
    });

    it('solves two values of an IRI that the replacement character or a lone surrogate may have generated', () => {
      expect(solve(toIri('iri', 'http://ex.org/', a), DF.namedNode('http://ex.org/%EF%BF%BD'))).toHaveLength(2);
    });

    it('solves several referenced values that encoded fixed text separates, and checks a repeated one', () => {
      expect(solve(toIri('iri', 'http://ex.org/', a, '/', b), DF.namedNode('http://ex.org/x-y/z')))
        .toEqual([{ a: 'x-y', b: 'z' }]);
      expect(solve(toIri('iri', 'http://ex.org/', a, '/', a), DF.namedNode('http://ex.org/x%20y/x%20y')))
        .toEqual([{ a: 'x y' }]);
      expect(solve(toIri('iri', 'http://ex.org/', a, '/', a), DF.namedNode('http://ex.org/x/y'))).toEqual([]);
      expect(solve(toIri('unencoded-iri', 'http://ex.org/', a, '/', a), DF.namedNode('http://ex.org/x/x')))
        .toEqual([{ a: 'x' }]);
    });

    it('solves two values where several generate the term', () => {
      expect(solve(toIri('iri', 'http://ex.org/', a, '-', b), DF.namedNode('http://ex.org/x-y-z'))).toHaveLength(2);
      expect(solve(toIri('iri', 'http://ex.org/', a, b), DF.namedNode('http://ex.org/xy'))).toHaveLength(2);
      expect(solve(toIri('unencoded-iri', 'http://ex.org/', a, '/', b), DF.namedNode('http://ex.org/x/y/z')))
        .toHaveLength(2);
    });

    it('finds no values of adjacent references quickly, where they can not reach the fixed text after them', () => {
      const adjacent = toIri('iri', 'http://ex.org/', a, b, DF.variable('c'), DF.variable('d'), '/z');
      expect(solve(adjacent, DF.namedNode(`http://ex.org/${'x'.repeat(200)}/y`))).toEqual([]);
      expect(solve(adjacent, DF.namedNode(`http://ex.org/${'x'.repeat(200)}/${'x'.repeat(200)}/z`))).toEqual([]);
    });

    it('solves a value relative to the base IRI, and two where an absolute one generates the IRI too', () => {
      expect(solve(toIri('iri', 'stops/', a), DF.namedNode('http://base.org/stops/1'))).toEqual([{ a: '1' }]);
      expect(solve(toIri('unsafe', a), DF.namedNode('http://base.org/1'))).toHaveLength(2);
      expect(solve(toIri('unencoded-iri', a), DF.namedNode('http://ex.org/1'))).toEqual([{ a: 'http://ex.org/1' }]);
      expect(solve(toIri('iri', 'stops/', a), DF.namedNode('http://ex.org/stops/1'))).toEqual([]);
      expect(solve(call(FUNCTION_MAPPING_TO_IRI, '', 'iri', 'http://ex.org/', a), DF.namedNode('http://ex.org/1')))
        .toEqual([{ a: '1' }]);
    });

    it('solves nothing of an IRI that the function would fail the query on', () => {
      expect(solve(toIri('unencoded-iri', 'http://ex.org/', a), DF.namedNode('http://ex.org/a b'))).toEqual([]);
    });

    it('solves the lexical form of a literal of the datatype, if well-typed', () => {
      const integer = call(FUNCTION_MAPPING_TO_LITERAL, datatypeInteger, a);
      expect(solve(integer, DF.literal('02', datatypeInteger))).toEqual([{ a: '02' }]);
      expect(solve(integer, DF.literal('x', datatypeInteger))).toEqual([]);
      expect(solve(integer, DF.literal('2'))).toEqual([]);
      expect(solve(integer, DF.namedNode('ex:2'))).toEqual([]);
      expect(solve(call(FUNCTION_MAPPING_TO_LITERAL, datatypeString, 'a-', a), DF.literal('a-b')))
        .toEqual([{ a: 'b' }]);
    });

    it('solves the lexical form of a language-tagged string, whose tag it lowercases', () => {
      expect(solve(call(FUNCTION_MAPPING_TO_LANGSTR, 'EN', a), DF.literal('x', 'en'))).toEqual([{ a: 'x' }]);
      expect(solve(call(FUNCTION_MAPPING_TO_LANGSTR, 'en', a), DF.literal('x', 'nl'))).toEqual([]);
    });

    it('solves no variables of a call without variable parts', () => {
      expect(solve(toIri('iri', 'http://ex.org/1'), DF.namedNode('http://ex.org/1'))).toEqual([{}]);
    });

    it('fills an opaque part with any text, which a solution does not give', () => {
      const nested = call(FUNCTION_MAPPING_IRI_SAFE, b);
      const template = toIri('iri', 'http://ex.org/', nested, '/', a);
      expect(solve(template, DF.namedNode('http://ex.org/x/y/z'))).toEqual([{ a: 'z' }]);
      expect(solve(template, DF.namedNode('http://ex.org/x'))).toEqual([]);
      // Each way to fill the opaque part is a solution, also where the variables have the same values in both
      expect(solve(toIri('iri', 'http://ex.org/', nested, a), DF.namedNode('http://ex.org/xy'))).toHaveLength(2);
      // The opaque part may hold the separator that the encoding of ?a never inserts
      expect(solve(toIri('iri', 'http://ex.org/', a, '/', nested), DF.namedNode('http://ex.org/x/y/z')))
        .toEqual([{ a: 'x' }]);
    });
  });

  describe('pairPartsOfSameTerms', () => {
    const nested = call(FUNCTION_MAPPING_IRI_SAFE, a);

    /**
     * Pair the parts of the generators of two calls.
     * @param left A call of a term generator.
     * @param right Another call of a term generator.
     * @return The pairs of parts, or undefined.
     */
    function pair(left: Algebra.Expression, right: Algebra.Expression): unknown {
      return pairPartsOfSameTerms(getTermGenerator(left)!, getTermGenerator(right)!);
    }

    it('pairs the parts of generators of the same kind, constants and skeleton', () => {
      const stringOf = (...parts: (string | RDF.Term | Algebra.Expression)[]): Algebra.Expression =>
        call(FUNCTION_MAPPING_TO_LITERAL, datatypeString, ...parts);
      const englishOf = (...parts: (string | RDF.Term | Algebra.Expression)[]): Algebra.Expression =>
        call(FUNCTION_MAPPING_TO_LANGSTR, 'en', ...parts);
      expect(pair(stringOf('stop ', a), stringOf('stop ', b))).toEqual([[ a, b ]]);
      expect(pair(englishOf(a, '!'), englishOf(nested, '!'))).toEqual([[ a, { expression: nested }]]);
      expect(pair(toIri('iri', 'http://ex.org/stop/', a, '/', b), toIri('iri', 'http://ex.org/stop/', b, '/', a)))
        .toEqual([[ a, b ], [ b, a ]]);
      expect(pair(toIri('iri', 'stop/', a), toIri('iri', 'stop/', b))).toEqual([[ a, b ]]);
      expect(pair(stringOf('a'), stringOf('a'))).toEqual([]);
    });

    it('pairs no parts of generators of other kinds or constants', () => {
      const literal = call(FUNCTION_MAPPING_TO_LITERAL, datatypeString, a);
      const integer = call(FUNCTION_MAPPING_TO_LITERAL, datatypeInteger, a);
      const english = call(FUNCTION_MAPPING_TO_LANGSTR, 'en', a);
      const iri = toIri('iri', 'stop/', a);
      expect(pair(literal, integer)).toBeUndefined();
      expect(pair(literal, english)).toBeUndefined();
      expect(pair(english, call(FUNCTION_MAPPING_TO_LANGSTR, 'nl', a))).toBeUndefined();
      expect(pair(english, iri)).toBeUndefined();
      expect(pair(iri, literal)).toBeUndefined();
      expect(pair(iri, toIri('uri', 'stop/', a))).toBeUndefined();
      expect(pair(iri, call(FUNCTION_MAPPING_TO_IRI, 'http://other.org/', 'iri', 'stop/', a))).toBeUndefined();
    });

    it('pairs no parts of generators with other skeletons', () => {
      expect(pair(toIri('iri', 'stop/', a), toIri('iri', 'route/', a))).toBeUndefined();
      expect(pair(toIri('iri', 'stop/', a), toIri('iri', 'stop/', a, '/', b))).toBeUndefined();
      expect(pair(toIri('iri', 'stop/', a, '/'), toIri('iri', 'stop/', a, b))).toBeUndefined();
    });

    it('pairs no parts of a value that splits in several ways', () => {
      expect(pair(toIri('iri', 'stop/', a, '-', b), toIri('iri', 'stop/', a, '-', b))).toBeUndefined();
      expect(pair(toIri('iri', 'stop/', a, b), toIri('iri', 'stop/', a, b))).toBeUndefined();
      expect(pair(toIri('unencoded-iri', 'stop/', a, '/', b), toIri('unencoded-iri', 'stop/', a, '/', b)))
        .toBeUndefined();
      expect(pair(toIri('iri', 'stop/', nested, '/', b), toIri('iri', 'stop/', a, '/', b))).toBeUndefined();
    });

    it('pairs no parts of IRIs whose value may be the IRI or follow the base IRI', () => {
      expect(pair(toIri('iri', 'http://base.org/', a), toIri('iri', 'http://base.org/', a))).toBeUndefined();
      expect(pair(toIri('iri', a), toIri('iri', a))).toBeUndefined();
    });
  });

  describe('createPartTextExpression', () => {
    /**
     * Create the expression of the text of the first part that is no fixed text of a call.
     * @param expression The call of a term generator.
     * @return The expression.
     */
    function textOfPart(expression: Algebra.Expression): Algebra.Expression | undefined {
      const generator = getTermGenerator(expression)!;
      const part = generator.parts.find(candidate => typeof candidate !== 'string')!;
      return createPartTextExpression(generator, part, AF);
    }
    const variable = AF.createTermExpression(a);
    const str = (expression: Algebra.Expression): Algebra.Expression =>
      AF.createOperatorExpression('str', [ expression ]);

    it('gives the string value of a part that is not encoded', () => {
      const nested = call(FUNCTION_MAPPING_IRI_SAFE, a);
      expect(textOfPart(call(FUNCTION_MAPPING_TO_LITERAL, datatypeString, a))).toEqual(str(variable));
      expect(textOfPart(toIri('unencoded-iri', a))).toEqual(str(variable));
      expect(textOfPart(toIri('iri', nested))).toEqual(str(nested));
    });

    it('gives the iri-safe of a variable that the iri encoding encodes, and nothing for the uri encoding', () => {
      expect(textOfPart(toIri('iri', a))).toEqual(call(FUNCTION_MAPPING_IRI_SAFE, a));
      expect(textOfPart(toIri('uri', a))).toBeUndefined();
    });
  });
});
