import { AlgebraFactory } from '@comunica/utils-algebra';
import { DataFactory } from 'rdf-data-factory';
import type { ITermShape, ITermShapeHole } from '../../lib';
import {
  createCallShapeDescriber,
  createTermShape,
  getFixedTextOf,
  getTermShapeOfTerm,
  isShapedExpressionFunction,
  solveTermShapeEquation,
} from '../../lib';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
const XSD_STRING = 'http://www.w3.org/2001/XMLSchema#string';
const XSD_INTEGER = 'http://www.w3.org/2001/XMLSchema#integer';
const RDF_LANG_STRING = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#langString';

/**
 * Create a hole that holds any text, which is the string value of a variable.
 * @param variableName The name of the variable.
 * @return The hole.
 */
function hole(variableName: string): ITermShapeHole {
  return { text: AF.createOperatorExpression('str', [ AF.createTermExpression(DF.variable(variableName)) ]) };
}

/**
 * Create a hole that only holds word characters and percent signs, as an encoded value does.
 * @param variableName The name of the variable.
 * @return The hole.
 */
function encodedHole(variableName: string): ITermShapeHole {
  return { ...hole(variableName), characterClass: String.raw`[\w%]` };
}

/**
 * Create the shape of an IRI.
 * @param parts The parts of its text.
 * @return The shape.
 */
function iri(...parts: (string | ITermShapeHole)[]): ITermShape {
  return createTermShape({ termType: 'NamedNode' }, parts);
}

/**
 * Create the shape of an xsd:string.
 * @param parts The parts of its text.
 * @return The shape.
 */
function string(...parts: (string | ITermShapeHole)[]): ITermShape {
  return createTermShape({ termType: 'Literal', datatype: XSD_STRING }, parts);
}

describe('createTermShape', () => {
  it('should merge fixed text that follows fixed text, and drop empty text', () => {
    const [ x, y ] = [ hole('x'), hole('y') ];
    expect(iri('http://', 'ex.org/', '', x, '', y, '/', 'end').parts).toEqual([ 'http://ex.org/', x, y, '/end' ]);
    expect(iri('', '').parts).toEqual([]);
  });
});

describe('getTermShapeOfTerm', () => {
  it('should give an IRI the shape of its text', () => {
    expect(getTermShapeOfTerm(DF.namedNode('http://ex.org/a'))).toEqual(iri('http://ex.org/a'));
  });

  it('should give a literal the shape of its lexical form, datatype and language', () => {
    expect(getTermShapeOfTerm(DF.literal('a'))).toEqual(string('a'));
    expect(getTermShapeOfTerm(DF.literal('')))
      .toEqual({ termType: 'Literal', datatype: XSD_STRING, parts: []});
    expect(getTermShapeOfTerm(DF.literal('a', 'EN')))
      .toEqual({ termType: 'Literal', datatype: RDF_LANG_STRING, language: 'en', parts: [ 'a' ]});
  });

  it('should give no shape to a literal with a base direction, a blank node or a variable', () => {
    expect(getTermShapeOfTerm(DF.literal('a', { language: 'en', direction: 'ltr' }))).toBeUndefined();
    expect(getTermShapeOfTerm(DF.blankNode('a'))).toBeUndefined();
    expect(getTermShapeOfTerm(DF.variable('a'))).toBeUndefined();
  });
});

describe('getFixedTextOf', () => {
  it('should give the text of a shape without holes only', () => {
    expect(getFixedTextOf(iri('http://ex.org/a'))).toBe('http://ex.org/a');
    expect(getFixedTextOf(iri())).toBe('');
    expect(getFixedTextOf(iri('http://ex.org/', hole('x')))).toBeUndefined();
  });
});

describe('shaped expression functions', () => {
  const shapedFunction = { describeCallShape: jest.fn(() => iri('http://ex.org/a')) };

  it('should be recognized by their describeCallShape method', () => {
    expect(isShapedExpressionFunction(shapedFunction)).toBe(true);
    expect(isShapedExpressionFunction({})).toBe(false);
    expect(isShapedExpressionFunction({ describeCallShape: true })).toBe(false);
  });

  it('should describe their calls through a describer by name', () => {
    const describeCallShape = createCallShapeDescriber(new Map([[ 'ex:shaped', shapedFunction ]]), AF);
    expect(describeCallShape('ex:shaped', [])).toEqual(iri('http://ex.org/a'));
    expect(shapedFunction.describeCallShape).toHaveBeenCalledWith([], AF);
    expect(describeCallShape('ex:other', [])).toBeUndefined();
  });
});

describe('solveTermShapeEquation', () => {
  const unsatisfiable = { type: 'unsatisfiable' };
  const undecided = { type: 'undecided' };

  describe('for terms of different kinds', () => {
    it('should have no solution for an IRI and a literal', () => {
      expect(solveTermShapeEquation(iri('a'), string('a'))).toEqual(unsatisfiable);
    });

    it('should have no solution for literals of different datatypes or languages', () => {
      const integer = createTermShape({ termType: 'Literal', datatype: XSD_INTEGER }, [ hole('x') ]);
      const english = createTermShape({ termType: 'Literal', datatype: RDF_LANG_STRING, language: 'en' }, [ 'a' ]);
      const dutch = createTermShape({ termType: 'Literal', datatype: RDF_LANG_STRING, language: 'nl' }, [ 'a' ]);
      expect(solveTermShapeEquation(string(hole('x')), integer)).toEqual(unsatisfiable);
      expect(solveTermShapeEquation(english, dutch)).toEqual(unsatisfiable);
      expect(solveTermShapeEquation(english, string('a'))).toEqual(unsatisfiable);
    });

    it('should be undecided for the same holes if a datatype or language is not known', () => {
      const [ x, y ] = [ hole('x'), hole('y') ];
      const anyLiteral = createTermShape({ termType: 'Literal' }, [ x ]);
      const anyLanguage = createTermShape({ termType: 'Literal', datatype: RDF_LANG_STRING }, [ x ]);
      const english = createTermShape({ termType: 'Literal', datatype: RDF_LANG_STRING, language: 'en' }, [ y ]);
      expect(solveTermShapeEquation(anyLiteral, string(y))).toEqual(undecided);
      expect(solveTermShapeEquation(string(y), anyLiteral)).toEqual(undecided);
      expect(solveTermShapeEquation(anyLanguage, english)).toEqual(undecided);
      expect(solveTermShapeEquation(english, english)).toEqual({ type: 'equalHoles', holePairs: [[ y, y ]]});
    });
  });

  describe('for a text without holes', () => {
    it('should hold for the same text, which equates no holes', () => {
      expect(solveTermShapeEquation(iri('http://ex.org/a'), iri('http://ex.org/a')))
        .toEqual({ type: 'equalHoles', holePairs: []});
      expect(solveTermShapeEquation(string(), string())).toEqual({ type: 'equalHoles', holePairs: []});
    });

    it('should have no solution for another text', () => {
      expect(solveTermShapeEquation(iri('http://ex.org/a'), iri('http://ex.org/b'))).toEqual(unsatisfiable);
      expect(solveTermShapeEquation(iri('http://ex.org/a'), iri('http://ex.org/ab'))).toEqual(unsatisfiable);
    });

    it('should have no solution for a text with holes that it does not match', () => {
      const stop = iri('http://ex.org/stop/', hole('id'));
      expect(solveTermShapeEquation(iri('http://ex.org/route/1'), stop)).toEqual(unsatisfiable);
      expect(solveTermShapeEquation(stop, iri('http://ex.org/route/1'))).toEqual(unsatisfiable);
      expect(solveTermShapeEquation(iri('a.c'), iri('a.', hole('x'), '+(c)'))).toEqual(unsatisfiable);
    });

    it('should have no solution if a hole cannot hold the characters that it must', () => {
      const stop = iri('http://ex.org/stop/', encodedHole('id'));
      expect(solveTermShapeEquation(iri('http://ex.org/stop/a/b'), stop)).toEqual(unsatisfiable);
      expect(solveTermShapeEquation(iri('http://ex.org/stop/a%2Fb'), stop)).toEqual(undecided);
    });

    it('should be undecided for a text with holes that it matches', () => {
      expect(solveTermShapeEquation(iri('http://ex.org/stop/1'), iri('http://ex.org/stop/', hole('id'))))
        .toEqual(undecided);
      expect(solveTermShapeEquation(string('a.c+(d)\nline'), string('a.', hole('x'), '+(d)', hole('y'))))
        .toEqual(undecided);
      expect(solveTermShapeEquation(string(''), string(hole('x')))).toEqual(undecided);
    });
  });

  describe('for two texts with holes', () => {
    it('should have no solution if they start differently', () => {
      expect(solveTermShapeEquation(iri('http://ex.org/stop/', hole('x')), iri('http://ex.org/route/', hole('y'))))
        .toEqual(unsatisfiable);
    });

    it('should have no solution if they end differently', () => {
      expect(solveTermShapeEquation(string(hole('x'), '-a'), string(hole('y'), '-b'))).toEqual(unsatisfiable);
    });

    it('should be undecided if one starts and ends as the other, with other fixed text', () => {
      expect(solveTermShapeEquation(iri('http://ex.org/', hole('x')), iri('http://ex.org/stop/', hole('y'))))
        .toEqual(undecided);
      expect(solveTermShapeEquation(iri('http://ex.org/stop/', hole('x')), iri('http://ex.org/', hole('y'))))
        .toEqual(undecided);
      expect(solveTermShapeEquation(string(hole('x'), '/a'), string(hole('y'), 'a'))).toEqual(undecided);
      expect(solveTermShapeEquation(string(hole('x'), 'a'), string(hole('y'), '/a'))).toEqual(undecided);
      expect(solveTermShapeEquation(string(hole('x')), string(hole('y'), hole('z')))).toEqual(undecided);
      expect(solveTermShapeEquation(string('a', hole('x'), 'b'), string(hole('y'), 'a', 'b'))).toEqual(undecided);
    });

    it('should equate the holes of one hole between the same fixed text', () => {
      const [ x, y ] = [ hole('x'), hole('y') ];
      expect(solveTermShapeEquation(string('stop ', x, '!'), string('stop ', y, '!')))
        .toEqual({ type: 'equalHoles', holePairs: [[ x, y ]]});
      expect(solveTermShapeEquation(string(x), string(y))).toEqual({ type: 'equalHoles', holePairs: [[ x, y ]]});
    });

    it('should be undecided for several holes that can hold the text between them', () => {
      expect(solveTermShapeEquation(string(hole('a'), '-', hole('b')), string(hole('c'), '-', hole('d'))))
        .toEqual(undecided);
      expect(solveTermShapeEquation(iri('a:', encodedHole('a'), encodedHole('b')), iri('a:', hole('c'), hole('d'))))
        .toEqual(undecided);
      // A hole of one shape cannot hold the slash, but its counterpart can
      expect(solveTermShapeEquation(iri('a:', encodedHole('a'), '/', hole('b')), iri('a:', hole('c'), '/', hole('d'))))
        .toEqual(undecided);
    });

    it('should equate several holes that cannot hold a character of the text after them', () => {
      const [ a, b, c, d ] = [ 'a', 'b', 'c', 'd' ].map(encodedHole);
      expect(solveTermShapeEquation(iri('a:', a, '_/', b, '.ttl'), iri('a:', c, '_/', d, '.ttl')))
        .toEqual({ type: 'equalHoles', holePairs: [[ a, c ], [ b, d ]]});
    });
  });
});
