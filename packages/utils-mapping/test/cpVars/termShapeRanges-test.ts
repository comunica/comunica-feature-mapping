import type { Algebra } from '@traqula/algebra-transformations-1-2';
import { AlgebraFactory } from '@traqula/algebra-transformations-1-2';
import { DataFactory } from 'rdf-data-factory';
import type { CallShapeDescriber, ITermShape } from '../../lib';
import { cpMetaOf, createTermShape, createTransformationContext } from '../../lib';
import { iriRange, literalRange, objectRange, RangeSet } from '../../lib/cpVars/RangeSet';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);

/**
 * Create the shape of the IRIs of a template `http://ex.org/<kind>/{id}`.
 * @param kind The fixed text before the hole.
 * @return The shape.
 */
function templateShape(kind: string): ITermShape {
  return createTermShape({ termType: 'NamedNode' }, [ `http://ex.org/${kind}/`, {}]);
}

const stop = templateShape('stop');
const route = templateShape('route');
const anyString = createTermShape({ termType: 'Literal' }, [{}]);

describe('RangeSet with term shapes', () => {
  it('should only hold the term types of its shapes, and the shapes of its term types', () => {
    const range = new RangeSet([ 'NamedNode', 'BlankNode' ], [ stop, anyString ]);
    expect([ ...range ]).toEqual([ 'NamedNode' ]);
    expect(range.termShapes).toEqual([ stop ]);
    expect([ ...new RangeSet(undefined, [ stop ]) ]).toEqual([]);
  });

  describe('meet', () => {
    it('should keep the shapes of the range that has shapes', () => {
      const range = new RangeSet([ 'NamedNode' ], [ stop ]);
      expect(range.meet(objectRange).termShapes).toEqual([ stop ]);
      expect(objectRange.meet(range).termShapes).toEqual([ stop ]);
      expect([ ...objectRange.meet(range) ]).toEqual([ 'NamedNode' ]);
      expect(objectRange.meet(iriRange).termShapes).toBeUndefined();
    });

    it('should be empty for shapes of another term type', () => {
      expect(new RangeSet([ 'NamedNode' ], [ stop ]).meet(literalRange).size).toBe(0);
    });

    it('should keep the shapes that can be equal to a shape of the other range', () => {
      const stopOrRoute = new RangeSet([ 'NamedNode' ], [ stop, route ]);
      const oneStop = new RangeSet([ 'NamedNode' ], [ createTermShape({ termType: 'NamedNode' }, [ 'http://ex.org/stop/1' ]) ]);
      expect(stopOrRoute.meet(oneStop).termShapes).toEqual([ stop ]);
      expect(oneStop.meet(stopOrRoute).termShapes).toEqual(oneStop.termShapes);
    });

    it('should be empty if no shape can be equal to a shape of the other range', () => {
      const met = new RangeSet([ 'NamedNode' ], [ stop ]).meet(new RangeSet([ 'NamedNode' ], [ route ]));
      expect(met.size).toBe(0);
      expect(met.termShapes).toEqual([]);
    });
  });

  describe('join', () => {
    it('should hold the shapes of every range', () => {
      const joined = RangeSet.join([
        new RangeSet([ 'NamedNode' ], [ stop ]),
        new RangeSet([ 'Literal' ], [ anyString ]),
        new RangeSet([ 'NamedNode' ], [ route ]),
      ]);
      expect([ ...joined ].sort()).toEqual([ 'Literal', 'NamedNode' ]);
      expect(joined.termShapes).toEqual([ stop, anyString, route ]);
    });

    it('should have no shapes if a range with terms has none', () => {
      const joined = RangeSet.join([ new RangeSet([ 'NamedNode' ], [ stop ]), iriRange ]);
      expect([ ...joined ]).toEqual([ 'NamedNode' ]);
      expect(joined.termShapes).toBeUndefined();
    });

    it('should ignore a range without terms', () => {
      expect(RangeSet.join([ new RangeSet([ 'NamedNode' ], [ stop ]), new RangeSet() ]).termShapes).toEqual([ stop ]);
      expect(RangeSet.join([]).size).toBe(0);
    });
  });
});

describe('cpMetaOf with the shapes that functions declare', () => {
  /**
   * Declare the shape of the template `http://ex.org/<kind>/{id}` for calls of `ex:<kind>`, except of `ex:opaque`.
   */
  const describeCallShape: CallShapeDescriber = functionName =>
    functionName === 'ex:opaque' ? undefined : templateShape(functionName.slice(3));
  const c = createTransformationContext(AF, describeCallShape);
  const [ x, id ] = [ DF.variable('x'), DF.variable('id') ];

  /**
   * Bind ?x to a call of a function on ?id, and keep the solutions in which the call gave a term.
   * @param functionName The name of the function.
   * @return The operation, which binds ?x in every solution.
   */
  function bindCall(functionName: string): Algebra.Operation {
    const call = AF.createNamedExpression(DF.namedNode(functionName), [ AF.createTermExpression(id) ]);
    return AF.createFilter(
      AF.createExtend(AF.createValues([ id ], [{ id: DF.literal('1') }]), x, call),
      AF.createOperatorExpression('bound', [ AF.createTermExpression(x) ]),
    );
  }

  /**
   * Filter an operation on ?x being the same term as an IRI.
   * @param input The operation.
   * @param iri The IRI.
   * @return The filter.
   */
  function filterSameTerm(input: Algebra.Operation, iri: string): Algebra.Operation {
    return AF.createFilter(input, AF.createOperatorExpression('sameterm', [
      AF.createTermExpression(x),
      AF.createTermExpression(DF.namedNode(iri)),
    ]));
  }

  const rangeOfX = (operation: Algebra.Operation): RangeSet => cpMetaOf(c, operation).vRanges.rangeOf('x');

  it('should give a variable the shape of the call it is bound to', () => {
    expect(rangeOfX(bindCall('ex:stop')).termShapes).toEqual([ stop ]);
    expect([ ...rangeOfX(bindCall('ex:stop')) ]).toEqual([ 'NamedNode' ]);
  });

  it('should give no shape for a call of a function that declares none', () => {
    expect(rangeOfX(bindCall('ex:opaque')).termShapes).toBeUndefined();
    expect(rangeOfX(bindCall('ex:opaque')).size).toBe(4);
  });

  it('should give a variable the shape of the constant it is bound to', () => {
    const bindConstant = AF.createExtend(AF.createJoin([]), x, AF.createTermExpression(DF.namedNode('http://ex.org/a')));
    expect(rangeOfX(bindConstant).termShapes).toEqual([ createTermShape({ termType: 'NamedNode' }, [ 'http://ex.org/a' ]) ]);
    const bindBlankNode = AF.createExtend(AF.createJoin([]), x, AF.createTermExpression(DF.blankNode('a')));
    expect(rangeOfX(bindBlankNode).termShapes).toBeUndefined();
  });

  it('should never bind a variable that a join binds to terms of two shapes that are never equal', () => {
    expect(rangeOfX(AF.createJoin([ bindCall('ex:stop'), bindCall('ex:route') ])).size).toBe(0);
    expect(rangeOfX(AF.createJoin([ bindCall('ex:stop'), bindCall('ex:stop') ])).termShapes).toEqual([ stop ]);
  });

  it('should keep the shapes of a variable that a join may leave unbound, as it then joins with any term', () => {
    const mayBind = (functionName: string): Algebra.Operation => (<Algebra.Filter> bindCall(functionName)).input;
    expect(rangeOfX(AF.createJoin([ mayBind('ex:stop'), mayBind('ex:route') ])).termShapes).toEqual([ stop, route ]);
  });

  it('should keep the shapes of the branches of a union that a join can match', () => {
    const stopOrRoute = AF.createUnion([ bindCall('ex:stop'), bindCall('ex:route') ]);
    expect(rangeOfX(stopOrRoute).termShapes).toEqual([ stop, route ]);
    expect(rangeOfX(AF.createJoin([ stopOrRoute, bindCall('ex:route') ])).termShapes).toEqual([ route ]);
    expect(rangeOfX(AF.createJoin([ stopOrRoute, bindCall('ex:trip') ])).size).toBe(0);
  });

  it('should never bind a variable that a filter equates to a constant its shape cannot be', () => {
    expect(rangeOfX(filterSameTerm(bindCall('ex:stop'), 'http://ex.org/route/1')).size).toBe(0);
    expect(rangeOfX(filterSameTerm(bindCall('ex:stop'), 'http://ex.org/stop/1')).termShapes).toEqual([ stop ]);
  });

  it('should compute the standard ranges without declared shapes', () => {
    const standard = createTransformationContext(AF);
    expect(cpMetaOf(standard, bindCall('ex:stop')).vRanges.rangeOf('x').termShapes).toBeUndefined();
  });
});
