import { ExpressionFunctionMappingToLiteral } from '@comunica/actor-function-factory-expression-mapping-to-literal';
import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import type { CallShapeDescriber } from '@comunica/utils-mapping';
import { createTermShape } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { XSD_STRING } from '@traqula/algebra-rml-alpha';
import { DataFactory } from 'rdf-data-factory';
import { equateHolesOfJoinKeys } from '../lib/equateHolesOfJoinKeys';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);

describe('equateHolesOfJoinKeys', () => {
  const [ x, y, z, key, otherKey, copy ] = [ 'x', 'y', 'z', 'key', 'otherKey', 'copy' ].map(name => DF.variable(name));
  const toLiteral = new ExpressionFunctionMappingToLiteral();

  /**
   * Describe the calls of to-literal as that function does, the calls of ex:opaque-hole as an xsd:string of one hole
   * without text, and no other calls.
   */
  const describeCallShape: CallShapeDescriber = (functionName, args) => {
    if (functionName === ExpressionFunctionMappingToLiteral.FUNCTION_NAME) {
      return toLiteral.describeCallShape(args, AF);
    }
    return functionName === 'ex:opaque-hole' ?
      createTermShape({ termType: 'Literal', datatype: XSD_STRING }, [{}]) :
      undefined;
  };

  const variable = (term: RDF.Variable): Algebra.Expression => AF.createTermExpression(term);
  const text = (value: string): Algebra.Expression => AF.createTermExpression(DF.literal(value));
  const str = (term: RDF.Variable): Algebra.Expression => AF.createOperatorExpression('str', [ variable(term) ]);

  /**
   * Create a call of to-literal for an xsd:string.
   * @param parts The parts of its value.
   * @return The call.
   */
  function stringOf(...parts: Algebra.Expression[]): Algebra.Expression {
    return AF.createNamedExpression(
      DF.namedNode(ExpressionFunctionMappingToLiteral.FUNCTION_NAME),
      [ AF.createTermExpression(DF.namedNode(XSD_STRING)), ...parts ],
    );
  }

  /**
   * Create an operation that binds some variables in every solution.
   * @param variables The variables.
   * @return The operation.
   */
  function rows(...variables: RDF.Variable[]): Algebra.Operation {
    return AF.createValues(variables, [ Object.fromEntries(variables.map(term => [ term.value, DF.literal('1') ])) ]);
  }

  /**
   * Bind a variable to an expression, and keep the solutions in which it is bound, as the lowering of a join does.
   * @param input The operation to bind in.
   * @param target The variable.
   * @param expression The expression.
   * @return The operation, which binds the variable in every solution.
   */
  function bindKey(input: Algebra.Operation, target: RDF.Variable, expression: Algebra.Expression): Algebra.Operation {
    return AF.createFilter(
      AF.createExtend(input, target, expression),
      AF.createOperatorExpression('bound', [ variable(target) ]),
    );
  }

  /**
   * Equate the holes of the join keys of an operation by the shapes of this test.
   * @param operation The operation.
   * @return The operation with equated holes.
   */
  function equateHoles(operation: Algebra.Operation): Algebra.Operation {
    return equateHolesOfJoinKeys(operation, describeCallShape, AF);
  }

  it('should bind the hole of a key of one hole between the same fixed text in both operands', () => {
    const left = bindKey(rows(x), key, stringOf(text('stop '), variable(x)));
    const right = bindKey(rows(y), key, stringOf(text('stop '), variable(y)));
    const part = DF.variable('keyPart0');
    expect(equateHoles(AF.createJoin([ left, right ]))).toEqual(AF.createJoin([
      AF.createExtend(left, part, str(x)),
      AF.createExtend(right, part, str(y)),
    ]));
  });

  it('should find the call that constructs a key through copies of it', () => {
    const left = bindKey(rows(x), key, stringOf(text('stop '), variable(x)));
    const right = bindKey(bindKey(rows(y), copy, stringOf(text('stop '), variable(y))), key, variable(copy));
    const part = DF.variable('keyPart0');
    expect(equateHoles(AF.createJoin([ left, right ]))).toEqual(AF.createJoin([
      AF.createExtend(left, part, str(x)),
      AF.createExtend(right, part, str(y)),
    ]));
  });

  it('should bind the holes of every key that operands construct, within a larger operation', () => {
    const construct = (term: RDF.Variable): Algebra.Operation => bindKey(
      bindKey(rows(term), key, stringOf(variable(term), text('!'))),
      otherKey,
      stringOf(text('a'), variable(term)),
    );
    const [ left, right ] = [ construct(x), construct(y) ];
    const [ part, otherPart ] = [ DF.variable('keyPart0'), DF.variable('keyPart1') ];
    expect(equateHoles(AF.createDistinct(AF.createJoin([ left, right ])))).toEqual(AF.createDistinct(AF.createJoin([
      AF.createExtend(AF.createExtend(left, part, str(x)), otherPart, str(x)),
      AF.createExtend(AF.createExtend(right, part, str(y)), otherPart, str(y)),
    ])));
  });

  it('should bind the hole of a key in every operand that constructs it, and keep the others', () => {
    const [ first, second, third ] = [ x, y, z ]
      .map(term => bindKey(rows(term), key, stringOf(text('stop '), variable(term))));
    const unrelated = rows(DF.variable('unrelated'));
    const otherwiseBound = rows(key);
    const part = DF.variable('keyPart0');
    expect(equateHoles(AF.createJoin([ unrelated, first, otherwiseBound, second, third ]))).toEqual(AF.createJoin([
      unrelated,
      AF.createExtend(first, part, str(x)),
      otherwiseBound,
      AF.createExtend(second, part, str(y)),
      AF.createExtend(third, part, str(z)),
    ]));
  });

  it('should coin variables that the operation does not use', () => {
    const left = bindKey(rows(x, DF.variable('keyPart0')), key, stringOf(text('stop '), variable(x)));
    const right = bindKey(rows(y), key, stringOf(text('stop '), variable(y)));
    const equated = <Algebra.Join> equateHoles(AF.createJoin([ left, right ]));
    expect((<Algebra.Extend> equated.input[0]).variable).toEqual(DF.variable('keyPart1'));
  });

  describe('should keep a join', () => {
    const left = bindKey(rows(x), key, stringOf(text('stop '), variable(x)));

    /**
     * Check that the join of the left operand with another operand is kept as it is.
     * @param right The other operand.
     */
    function expectKept(right: Algebra.Operation): void {
      const join = AF.createJoin([ left, right ]);
      expect(equateHoles(join)).toEqual(join);
    }

    it('on a key of several holes that can hold the text between them', () => {
      const pair = (first: RDF.Variable, second: RDF.Variable): Algebra.Expression =>
        stringOf(variable(first), text('-'), variable(second));
      const join = AF.createJoin([ bindKey(rows(x, z), key, pair(x, z)), bindKey(rows(y, z), key, pair(y, z)) ]);
      expect(equateHoles(join)).toEqual(join);
    });

    it('on keys that are never the same term, which is for whoever prunes to tell', () => {
      expectKept(bindKey(rows(y), key, stringOf(text('route '), variable(y))));
    });

    it('on a key that an operand may leave unbound, which then joins with any key', () => {
      expectKept(AF.createExtend(AF.createValues([ y ], [{}]), key, stringOf(text('stop '), variable(y))));
    });

    it('on a key that an operand does not construct by a call', () => {
      expectKept(rows(key));
      expectKept(bindKey(rows(y), key, str(y)));
    });

    it('on a key that an operand constructs below another operation', () => {
      expectKept(AF.createDistinct(bindKey(rows(y), key, stringOf(text('stop '), variable(y)))));
    });

    it('on a key of a function that declares no shape', () => {
      expectKept(bindKey(rows(y), key, AF.createNamedExpression(DF.namedNode('ex:opaque'), [ variable(y) ])));
    });

    it('on keys without holes, or with a hole without text', () => {
      const constantJoin = AF.createJoin([ x, y ].map(term => bindKey(rows(term), key, stringOf(text('a')))));
      expect(equateHoles(constantJoin)).toEqual(constantJoin);
      const opaqueHole = (): Algebra.Operation =>
        bindKey(rows(y), key, AF.createNamedExpression(DF.namedNode('ex:opaque-hole'), [ variable(y) ]));
      const opaqueJoin = AF.createJoin([ opaqueHole(), opaqueHole() ]);
      expect(equateHoles(opaqueJoin)).toEqual(opaqueJoin);
    });

    it('on variables that both operands bind without constructing them', () => {
      expectKept(bindKey(rows(x), otherKey, variable(x)));
    });
  });
});
