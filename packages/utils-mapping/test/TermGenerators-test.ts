import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';
import { DataFactory } from 'rdf-data-factory';
import {
  FUNCTION_MAPPING_IRI_SAFE,
  FUNCTION_MAPPING_TO_IRI,
  FUNCTION_MAPPING_TO_LANGSTR,
  FUNCTION_MAPPING_TO_LITERAL,
  getStringValuesGeneratingTerm,
  getTermGenerator,
} from '../lib';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
const XSD = 'http://www.w3.org/2001/XMLSchema#';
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
 * Get the string values that generate a term, as an object.
 * @param expression The term generator.
 * @param term The term.
 * @return The string value of each variable, false, or undefined.
 */
function solve(expression: Algebra.Expression, term: RDF.Term): Record<string, string> | false | undefined {
  const stringValues = getStringValuesGeneratingTerm(expression, term);
  return stringValues ? Object.fromEntries(stringValues) : stringValues;
}

describe('TermGenerators', () => {
  describe('getTermGenerator', () => {
    it('reads the fixed text and variables of a call as its parts', () => {
      expect(getTermGenerator(toIri('iri', 'http://ex.org/', a, '/', DF.namedNode('ex:c')))?.parts)
        .toEqual([ 'http://ex.org/', a, '/', 'ex:c' ]);
      expect(getTermGenerator(call(FUNCTION_MAPPING_TO_LITERAL, DF.namedNode(`${XSD}string`), a))?.parts)
        .toEqual([ a ]);
      expect(getTermGenerator(call(FUNCTION_MAPPING_TO_LANGSTR, 'en', 'x', a))?.parts).toEqual([ 'x', a ]);
    });

    it('reads no other expression, and no call with an argument it can not read', () => {
      const nested = call(FUNCTION_MAPPING_IRI_SAFE, a);
      expect(getTermGenerator(AF.createTermExpression(a))).toBeUndefined();
      expect(getTermGenerator(nested)).toBeUndefined();
      expect(getTermGenerator(toIri('iri', 'http://ex.org/', nested))).toBeUndefined();
      expect(getTermGenerator(toIri('constructor', a))).toBeUndefined();
      expect(getTermGenerator(call(FUNCTION_MAPPING_TO_IRI, a, 'iri', a))).toBeUndefined();
      expect(getTermGenerator(call(FUNCTION_MAPPING_TO_IRI, 'http://base.org/'))).toBeUndefined();
      expect(getTermGenerator(call(FUNCTION_MAPPING_TO_LITERAL, a, a))).toBeUndefined();
      expect(getTermGenerator(call(FUNCTION_MAPPING_TO_LITERAL, `${XSD}string`, nested))).toBeUndefined();
      expect(getTermGenerator(call(FUNCTION_MAPPING_TO_LANGSTR, a, a))).toBeUndefined();
      expect(getTermGenerator(call(FUNCTION_MAPPING_TO_LANGSTR, 'en', nested))).toBeUndefined();
    });
  });

  describe('getStringValuesGeneratingTerm', () => {
    it('solves the referenced value of a template, or finds that none generates the IRI', () => {
      const stops = toIri('iri', 'http://ex.org/stops/', a);
      expect(solve(stops, DF.namedNode('http://ex.org/stops/4__1'))).toEqual({ a: '4__1' });
      expect(solve(stops, DF.namedNode('http://ex.org/stops/'))).toEqual({ a: '' });
      expect(solve(stops, DF.namedNode('http://ex.org/routes/1'))).toBe(false);
      expect(solve(stops, DF.literal('http://ex.org/stops/1'))).toBe(false);
    });

    it('decodes a referenced value, and finds none for a text the encoding never gives', () => {
      const stops = toIri('iri', 'http://ex.org/stops/', a);
      expect(solve(stops, DF.namedNode('http://ex.org/stops/Zoë%20K%2F1'))).toEqual({ a: 'Zoë K/1' });
      expect(solve(stops, DF.namedNode('http://ex.org/stops/a/b'))).toBe(false);
      expect(solve(stops, DF.namedNode('http://ex.org/stops/%2f'))).toBe(false);
      expect(solve(toIri('uri', 'http://ex.org/', a), DF.namedNode('http://ex.org/Zo%C3%AB'))).toEqual({ a: 'Zoë' });
    });

    it('solves nothing of an IRI that the replacement character or a lone surrogate may have generated', () => {
      expect(solve(toIri('iri', 'http://ex.org/', a), DF.namedNode('http://ex.org/%EF%BF%BD'))).toBeUndefined();
    });

    it('solves several referenced values that encoded fixed text separates, and checks a repeated one', () => {
      expect(solve(toIri('iri', 'http://ex.org/', a, '/', b), DF.namedNode('http://ex.org/x-y/z')))
        .toEqual({ a: 'x-y', b: 'z' });
      expect(solve(toIri('iri', 'http://ex.org/', a, '/', a), DF.namedNode('http://ex.org/x/x'))).toEqual({ a: 'x' });
      expect(solve(toIri('iri', 'http://ex.org/', a, '/', a), DF.namedNode('http://ex.org/x/y'))).toBe(false);
    });

    it('solves nothing where several values generate the term', () => {
      expect(solve(toIri('iri', 'http://ex.org/', a, '-', b), DF.namedNode('http://ex.org/x-y-z'))).toBeUndefined();
      expect(solve(toIri('iri', 'http://ex.org/', a, b), DF.namedNode('http://ex.org/xy'))).toBeUndefined();
      expect(solve(toIri('unencoded-iri', 'http://ex.org/', a, '/', b), DF.namedNode('http://ex.org/x/y/z')))
        .toBeUndefined();
    });

    it('solves a value relative to the base IRI, and nothing where an absolute one generates the IRI too', () => {
      expect(solve(toIri('iri', 'stops/', a), DF.namedNode('http://base.org/stops/1'))).toEqual({ a: '1' });
      expect(solve(toIri('unsafe', a), DF.namedNode('http://base.org/1'))).toBeUndefined();
      expect(solve(toIri('unencoded-iri', a), DF.namedNode('http://ex.org/1'))).toEqual({ a: 'http://ex.org/1' });
      expect(solve(toIri('iri', 'stops/', a), DF.namedNode('http://ex.org/stops/1'))).toBe(false);
      expect(solve(call(FUNCTION_MAPPING_TO_IRI, '', 'iri', 'http://ex.org/', a), DF.namedNode('http://ex.org/1')))
        .toEqual({ a: '1' });
    });

    it('solves nothing of an IRI that the function would fail the query on', () => {
      expect(solve(toIri('unencoded-iri', 'http://ex.org/', a), DF.namedNode('http://ex.org/a b'))).toBe(false);
    });

    it('solves the lexical form of a literal of the datatype, if well-typed', () => {
      const integer = call(FUNCTION_MAPPING_TO_LITERAL, DF.namedNode(`${XSD}integer`), a);
      expect(solve(integer, DF.literal('02', DF.namedNode(`${XSD}integer`)))).toEqual({ a: '02' });
      expect(solve(integer, DF.literal('x', DF.namedNode(`${XSD}integer`)))).toBe(false);
      expect(solve(integer, DF.literal('2'))).toBe(false);
      expect(solve(call(FUNCTION_MAPPING_TO_LITERAL, `${XSD}string`, 'a-', a), DF.literal('a-b'))).toEqual({ a: 'b' });
      const langString = call(FUNCTION_MAPPING_TO_LITERAL, 'http://www.w3.org/1999/02/22-rdf-syntax-ns#langString', a);
      expect(solve(langString, DF.literal('x', 'en'))).toBe(false);
    });

    it('solves the lexical form of a language-tagged string, whose tag it lowercases', () => {
      expect(solve(call(FUNCTION_MAPPING_TO_LANGSTR, 'EN', a), DF.literal('x', 'en'))).toEqual({ a: 'x' });
      expect(solve(call(FUNCTION_MAPPING_TO_LANGSTR, 'en', a), DF.literal('x', 'nl'))).toBe(false);
      expect(solve(call(FUNCTION_MAPPING_TO_LANGSTR, 'not a tag', a), DF.literal('x', 'not a tag'))).toBe(false);
    });

    it('solves no variables of a call without variable parts, and nothing of another expression', () => {
      expect(solve(toIri('iri', 'http://ex.org/1'), DF.namedNode('http://ex.org/1'))).toEqual({});
      expect(solve(AF.createTermExpression(a), DF.namedNode('http://ex.org/1'))).toBeUndefined();
    });
  });
});
