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
  generateTermOfPartTexts,
  getConstantGeneratedTerm,
  getGeneratedTermKind,
  getPartTextsGeneratingTerm,
  getStringValue,
  getStringValuePart,
  getTermGenerator,
  getToIriPartText,
  IRI_VALUE_ENCODINGS,
  sameTermsHaveSamePartTexts,
  solveStringValuesGeneratingTerm,
  xsd,
} from '../lib';
import type { MappingArgument } from './mappingCall';
import { mappingCall } from './mappingCall';

const AF = new AlgebraFactory(DF);
const a = DF.variable('a');
const b = DF.variable('b');

/**
 * Create a call of to-iri with the base IRI http://base.org/.
 * @param encoding The encoding of the referenced values.
 * @param parts The parts of the template.
 * @return The call.
 */
function toIri(encoding: string, ...parts: MappingArgument[]): Algebra.Expression {
  return mappingCall(FUNCTION_MAPPING_TO_IRI, 'http://base.org/', encoding, ...parts);
}

/**
 * Solve the string values of the variables and the opaque part of a term generator that generate a term.
 * @param expression The call of the term generator, with at most one opaque part.
 * @param term The term.
 * @return The solutions, as objects, with the string value of the opaque part as `opaque`.
 */
function solve(expression: Algebra.Expression, term: RDF.Term): Record<string, string>[] {
  return solveStringValuesGeneratingTerm(getTermGenerator(expression)!, term).map(solution => Object.fromEntries(
    [ ...solution ].map(([ partKey, value ]) => [ typeof partKey === 'string' ? partKey : 'opaque', value ]),
  ));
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
      expect(getTermGenerator(mappingCall(FUNCTION_MAPPING_TO_LITERAL, datatypeString, a)))
        .toEqual({ kind: 'literal', datatype: datatypeString.value, parts: [ a ]});
      expect(getTermGenerator(mappingCall(FUNCTION_MAPPING_TO_LANGSTR, 'en', 'x', a)))
        .toEqual({ kind: 'langString', language: 'en', parts: [ 'x', a ]});
    });

    it('reads any other part as an opaque part, such as a nested call or a constant without string value', () => {
      const nested = mappingCall(FUNCTION_MAPPING_IRI_SAFE, a);
      const blankNode = AF.createTermExpression(DF.blankNode());
      expect(getTermGenerator(toIri('iri', 'http://ex.org/', nested, '/', blankNode))?.parts)
        .toEqual([ 'http://ex.org/', { expression: nested }, '/', { expression: blankNode }]);
      expect(getTermGenerator(mappingCall(FUNCTION_MAPPING_TO_LITERAL, datatypeString, nested))?.parts)
        .toEqual([{ expression: nested }]);
      expect(getTermGenerator(mappingCall(FUNCTION_MAPPING_TO_LANGSTR, 'en', nested))?.parts)
        .toEqual([{ expression: nested }]);
    });

    it('reads no other expression, and no call with a base IRI, encoding, datatype or language of no constant', () => {
      expect(getTermGenerator(AF.createTermExpression(a))).toBeUndefined();
      expect(getTermGenerator(mappingCall(FUNCTION_MAPPING_IRI_SAFE, a))).toBeUndefined();
      expect(getTermGenerator(toIri('constructor', a))).toBeUndefined();
      expect(getTermGenerator(toIri(<any> a, a))).toBeUndefined();
      expect(getTermGenerator(mappingCall(FUNCTION_MAPPING_TO_IRI, a, 'iri', a))).toBeUndefined();
      expect(getTermGenerator(mappingCall(FUNCTION_MAPPING_TO_IRI))).toBeUndefined();
      expect(getTermGenerator(mappingCall(FUNCTION_MAPPING_TO_LITERAL, a, a))).toBeUndefined();
      expect(getTermGenerator(mappingCall(FUNCTION_MAPPING_TO_LANGSTR, a, a))).toBeUndefined();
      expect(getTermGenerator(mappingCall(FUNCTION_MAPPING_TO_LITERAL, a, 'x'))).toBeUndefined();
    });
  });

  describe('getGeneratedTermKind', () => {
    const kindOf = (expression: Algebra.Expression): RDF.Term | undefined =>
      getGeneratedTermKind(getTermGenerator(expression)!);

    it('gives a term of the kind the function generates, with the empty string as value', () => {
      expect(kindOf(toIri('iri', a))).toEqual(DF.namedNode(''));
      expect(kindOf(mappingCall(FUNCTION_MAPPING_TO_LITERAL, datatypeInteger, a)))
        .toEqual(DF.literal('', datatypeInteger));
      expect(kindOf(mappingCall(FUNCTION_MAPPING_TO_LANGSTR, 'EN', a))).toEqual(DF.literal('', 'en'));
    });

    it('gives none where the function fails the query on every value', () => {
      expect(kindOf(mappingCall(FUNCTION_MAPPING_TO_LITERAL, RDF_LANG_STRING, a))).toBeUndefined();
      expect(kindOf(mappingCall(FUNCTION_MAPPING_TO_LANGSTR, 'not a tag', a))).toBeUndefined();
    });
  });

  describe('generateTerm', () => {
    it('generates the term of a value, or none where the function fails the query', () => {
      const integer = getTermGenerator(mappingCall(FUNCTION_MAPPING_TO_LITERAL, datatypeInteger, a))!;
      expect(generateTerm(integer, '02')).toEqual(DF.literal('02', datatypeInteger));
      expect(generateTerm(integer, 'x')).toBeUndefined();
      expect(generateTerm(getTermGenerator(mappingCall(FUNCTION_MAPPING_TO_LITERAL, RDF_LANG_STRING, a))!, 'x'))
        .toBeUndefined();
      expect(generateTerm(getTermGenerator(mappingCall(FUNCTION_MAPPING_TO_LANGSTR, 'EN', a))!, 'x'))
        .toEqual(DF.literal('x', 'en'));
      expect(generateTerm(getTermGenerator(mappingCall(FUNCTION_MAPPING_TO_LANGSTR, 'not a tag', a))!, 'x'))
        .toBeUndefined();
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
      expect(getToIriPartText(<Algebra.NamedExpression> mappingCall(FUNCTION_MAPPING_TO_IRI, 'ex:'), DF.literal('a')))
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
      expect(solve(mappingCall(FUNCTION_MAPPING_TO_IRI, '', 'iri', 'http://ex.org/', a), DF.namedNode('http://ex.org/1')))
        .toEqual([{ a: '1' }]);
    });

    it('solves nothing of an IRI that the function would fail the query on', () => {
      expect(solve(toIri('unencoded-iri', 'http://ex.org/', a), DF.namedNode('http://ex.org/a b'))).toEqual([]);
    });

    it('solves the lexical form of a literal of the datatype, if well-typed', () => {
      const integer = mappingCall(FUNCTION_MAPPING_TO_LITERAL, datatypeInteger, a);
      expect(solve(integer, DF.literal('02', datatypeInteger))).toEqual([{ a: '02' }]);
      expect(solve(integer, DF.literal('x', datatypeInteger))).toEqual([]);
      expect(solve(integer, DF.literal('2'))).toEqual([]);
      expect(solve(integer, DF.namedNode('ex:2'))).toEqual([]);
      expect(solve(mappingCall(FUNCTION_MAPPING_TO_LITERAL, datatypeString, 'a-', a), DF.literal('a-b')))
        .toEqual([{ a: 'b' }]);
    });

    it('solves the lexical form of a language-tagged string, whose tag it lowercases', () => {
      expect(solve(mappingCall(FUNCTION_MAPPING_TO_LANGSTR, 'EN', a), DF.literal('x', 'en'))).toEqual([{ a: 'x' }]);
      expect(solve(mappingCall(FUNCTION_MAPPING_TO_LANGSTR, 'en', a), DF.literal('x', 'nl'))).toEqual([]);
    });

    it('solves no variables of a call without variable parts', () => {
      expect(solve(toIri('iri', 'http://ex.org/1'), DF.namedNode('http://ex.org/1'))).toEqual([{}]);
    });

    it('solves the string value of an opaque part, which may hold any text', () => {
      const nested = mappingCall(FUNCTION_MAPPING_IRI_SAFE, b);
      const template = toIri('iri', 'http://ex.org/', nested, '/', a);
      // The opaque part holds the separator that the encoding of ?a never inserts
      expect(solve(template, DF.namedNode('http://ex.org/x/y/z'))).toEqual([{ opaque: 'x/y', a: 'z' }]);
      expect(solve(template, DF.namedNode('http://ex.org/x'))).toEqual([]);
      expect(solve(toIri('iri', 'http://ex.org/', a, '/', nested), DF.namedNode('http://ex.org/x/y/z')))
        .toEqual([{ a: 'x', opaque: 'y/z' }]);
      expect(solve(toIri('iri', 'http://ex.org/', nested, a), DF.namedNode('http://ex.org/xy'))).toHaveLength(2);
    });
  });

  describe('sameTermsHaveSamePartTexts', () => {
    const nested = mappingCall(FUNCTION_MAPPING_IRI_SAFE, a);

    /**
     * Check if the generators of two calls give the same term only for the same texts of their varying parts.
     * @param left A call of a term generator.
     * @param right Another call of a term generator.
     * @return If they do.
     */
    function haveSamePartTexts(left: Algebra.Expression, right: Algebra.Expression): boolean {
      return sameTermsHaveSamePartTexts(getTermGenerator(left)!, getTermGenerator(right)!);
    }

    it('holds for generators of the same kind, constants and fixed text, which split in one way', () => {
      const stringOf = (...parts: MappingArgument[]): Algebra.Expression =>
        mappingCall(FUNCTION_MAPPING_TO_LITERAL, datatypeString, ...parts);
      const englishOf = (...parts: MappingArgument[]): Algebra.Expression =>
        mappingCall(FUNCTION_MAPPING_TO_LANGSTR, 'en', ...parts);
      expect(haveSamePartTexts(stringOf('stop ', a), stringOf('stop ', b))).toBe(true);
      expect(haveSamePartTexts(englishOf(a, '!'), englishOf(nested, '!'))).toBe(true);
      expect(haveSamePartTexts(toIri('iri', 'http://ex.org/stop/', a, '/', b), toIri('iri', 'http://ex.org/stop/', b, '/', a))).toBe(true);
      expect(haveSamePartTexts(toIri('iri', 'stop/', a), toIri('iri', 'stop/', b))).toBe(true);
      expect(haveSamePartTexts(stringOf('a'), stringOf('a'))).toBe(true);
    });

    it('fails for generators of other kinds or constants', () => {
      const literal = mappingCall(FUNCTION_MAPPING_TO_LITERAL, datatypeString, a);
      const integer = mappingCall(FUNCTION_MAPPING_TO_LITERAL, datatypeInteger, a);
      const english = mappingCall(FUNCTION_MAPPING_TO_LANGSTR, 'en', a);
      const iri = toIri('iri', 'stop/', a);
      expect(haveSamePartTexts(literal, integer)).toBe(false);
      expect(haveSamePartTexts(literal, english)).toBe(false);
      expect(haveSamePartTexts(english, mappingCall(FUNCTION_MAPPING_TO_LANGSTR, 'nl', a))).toBe(false);
      expect(haveSamePartTexts(english, iri)).toBe(false);
      expect(haveSamePartTexts(iri, literal)).toBe(false);
      expect(haveSamePartTexts(iri, toIri('uri', 'stop/', a))).toBe(false);
      expect(haveSamePartTexts(iri, mappingCall(FUNCTION_MAPPING_TO_IRI, 'http://other.org/', 'iri', 'stop/', a))).toBe(false);
    });

    it('fails for generators with other fixed text or other numbers of parts', () => {
      expect(haveSamePartTexts(toIri('iri', 'stop/', a), toIri('iri', 'route/', a))).toBe(false);
      expect(haveSamePartTexts(toIri('iri', 'stop/', a), toIri('iri', 'stop/', a, '/', b))).toBe(false);
      expect(haveSamePartTexts(toIri('iri', 'stop/', a, '/'), toIri('iri', 'stop/', a, b))).toBe(false);
    });

    it('fails for a value that splits in several ways', () => {
      expect(haveSamePartTexts(toIri('iri', 'stop/', a, '-', b), toIri('iri', 'stop/', a, '-', b))).toBe(false);
      expect(haveSamePartTexts(toIri('iri', 'stop/', a, b), toIri('iri', 'stop/', a, b))).toBe(false);
      expect(haveSamePartTexts(toIri('unencoded-iri', 'stop/', a, '/', b), toIri('unencoded-iri', 'stop/', a, '/', b)))
        .toBe(false);
      expect(haveSamePartTexts(toIri('iri', 'stop/', nested, '/', b), toIri('iri', 'stop/', a, '/', b))).toBe(false);
    });

    it('fails for IRIs whose value may be the IRI or follow the base IRI', () => {
      expect(haveSamePartTexts(toIri('iri', 'http://base.org/', a), toIri('iri', 'http://base.org/', a))).toBe(false);
      expect(haveSamePartTexts(toIri('iri', a), toIri('iri', a))).toBe(false);
    });
  });

  describe('part texts', () => {
    const nested = mappingCall(FUNCTION_MAPPING_IRI_SAFE, a);

    /**
     * Check that the texts of the varying parts of a call that generate a term generate it again.
     * @param expression The call of a term generator whose value splits in one way.
     * @param term The term.
     * @param partTexts The text of each varying part, or undefined if it does not generate the term.
     */
    function expectPartTexts(expression: Algebra.Expression, term: RDF.Term, partTexts: string[] | undefined): void {
      const generator = getTermGenerator(expression)!;
      expect(getPartTextsGeneratingTerm(generator, term)).toEqual(partTexts);
      expect(partTexts && generateTermOfPartTexts(generator, partTexts)).toEqual(partTexts && term);
    }

    it('are the encoded string values of the varying parts, in order', () => {
      const stop = mappingCall(FUNCTION_MAPPING_TO_LITERAL, datatypeString, 'stop ', a);
      expectPartTexts(stop, DF.literal('stop 2'), [ '2' ]);
      expectPartTexts(stop, DF.literal('route 2'), undefined);
      expectPartTexts(toIri('iri', 'ex://', a, '/', b), DF.namedNode('ex://a%20b/c'), [ 'a%20b', 'c' ]);
      expectPartTexts(toIri('iri', 'ex://', nested), DF.namedNode('ex://a%20b'), [ 'a%20b' ]);
    });

    it('generate no term where they give an ill-typed literal', () => {
      const integer = getTermGenerator(mappingCall(FUNCTION_MAPPING_TO_LITERAL, datatypeInteger, a))!;
      expect(generateTermOfPartTexts(integer, [ '1' ])).toEqual(DF.literal('1', datatypeInteger));
      expect(generateTermOfPartTexts(integer, [ 'a' ])).toBeUndefined();
    });
  });

  describe('getStringValuePart', () => {
    it('gives the only part of xsd:string literals that varies', () => {
      const partOf = (...args: MappingArgument[]): unknown =>
        getStringValuePart(getTermGenerator(mappingCall(FUNCTION_MAPPING_TO_LITERAL, ...args))!);
      expect(partOf(datatypeString, a)).toEqual(a);
      expect(partOf(datatypeString, 'a')).toBeUndefined();
      expect(partOf(datatypeString, 'stop ', a)).toBeUndefined();
      expect(partOf(datatypeInteger, a)).toBeUndefined();
      expect(getStringValuePart(getTermGenerator(toIri('iri', a))!)).toBeUndefined();
    });
  });
});
