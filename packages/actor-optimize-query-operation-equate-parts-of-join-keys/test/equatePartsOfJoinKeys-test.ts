import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import {
  datatypeString,
  FUNCTION_MAPPING_IRI_SAFE,
  FUNCTION_MAPPING_TO_IRI,
  FUNCTION_MAPPING_TO_LITERAL,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { DataFactory } from 'rdf-data-factory';
import { equatePartsOfJoinKeys } from '../lib/equatePartsOfJoinKeys';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);

describe('equatePartsOfJoinKeys', () => {
  const [ x, y, z, key, otherKey, copy ] = [ 'x', 'y', 'z', 'key', 'otherKey', 'copy' ].map(name => DF.variable(name));
  const part = DF.variable('keyPart0');

  /**
   * Create the expression of a variable or another term.
   * @param term The term.
   * @return The expression.
   */
  function variable(term: RDF.Term): Algebra.Expression {
    return AF.createTermExpression(term);
  }

  /**
   * Create the expression of fixed text.
   * @param value The text.
   * @return The expression.
   */
  function text(value: string): Algebra.Expression {
    return AF.createTermExpression(DF.literal(value));
  }

  /**
   * Create the STR of an expression.
   * @param expression The expression.
   * @return The STR.
   */
  function str(expression: Algebra.Expression): Algebra.Expression {
    return AF.createOperatorExpression('str', [ expression ]);
  }

  /**
   * Create a call of to-literal for an xsd:string.
   * @param parts The parts of its value.
   * @return The call.
   */
  function stringOf(...parts: Algebra.Expression[]): Algebra.Expression {
    return AF.createNamedExpression(DF.namedNode(FUNCTION_MAPPING_TO_LITERAL), [ variable(datatypeString), ...parts ]);
  }

  /**
   * Create a call of to-iri with the base IRI http://ex.org/.
   * @param encoding The encoding of its variables.
   * @param parts The parts of its value.
   * @return The call.
   */
  function iriOf(encoding: string, ...parts: Algebra.Expression[]): Algebra.Expression {
    return AF.createNamedExpression(DF.namedNode(FUNCTION_MAPPING_TO_IRI), [ text('http://ex.org/'), text(encoding), ...parts ]);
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
   * Equate the parts of the join keys of an operation.
   * @param operation The operation.
   * @return The operation with equated parts.
   */
  function equateParts(operation: Algebra.Operation): Algebra.Operation {
    return equatePartsOfJoinKeys(operation, AF);
  }

  it('should bind the part of a key of one part between the same fixed text in both operands', () => {
    const left = bindKey(rows(x), key, stringOf(text('stop '), variable(x)));
    const right = bindKey(rows(y), key, stringOf(text('stop '), variable(y)));
    expect(equateParts(AF.createJoin([ left, right ]))).toEqual(AF.createJoin([
      AF.createExtend(left, part, str(variable(x))),
      AF.createExtend(right, part, str(variable(y))),
    ]));
  });

  it('should find the call that constructs a key through copies of it', () => {
    const left = bindKey(rows(x), key, stringOf(text('stop '), variable(x)));
    const right = bindKey(bindKey(rows(y), copy, stringOf(text('stop '), variable(y))), key, variable(copy));
    expect(equateParts(AF.createJoin([ left, right ]))).toEqual(AF.createJoin([
      AF.createExtend(left, part, str(variable(x))),
      AF.createExtend(right, part, str(variable(y))),
    ]));
  });

  it('should bind the encoded text of the parts of an IRI, which a separator the encoding never inserts splits', () => {
    const iriSafe = (term: RDF.Variable): Algebra.Expression =>
      AF.createNamedExpression(DF.namedNode(FUNCTION_MAPPING_IRI_SAFE), [ variable(term) ]);
    const generate = (first: RDF.Variable, second: RDF.Variable): Algebra.Expression =>
      iriOf('iri', text('http://ex.org/stop/'), variable(first), text('/'), variable(second));
    const left = bindKey(rows(x, z), key, generate(x, z));
    const right = bindKey(rows(y, z), key, generate(y, z));
    const nextPart = DF.variable('keyPart1');
    expect(equateParts(AF.createJoin([ left, right ]))).toEqual(AF.createJoin([
      AF.createExtend(AF.createExtend(left, part, iriSafe(x)), nextPart, iriSafe(z)),
      AF.createExtend(AF.createExtend(right, part, iriSafe(y)), nextPart, iriSafe(z)),
    ]));
  });

  it('should bind the string value of an opaque part, such as a nested call', () => {
    const upper = (term: RDF.Variable): Algebra.Expression => AF.createOperatorExpression('ucase', [ variable(term) ]);
    const left = bindKey(rows(x), key, stringOf(text('stop '), upper(x)));
    const right = bindKey(rows(y), key, stringOf(text('stop '), upper(y)));
    expect(equateParts(AF.createJoin([ left, right ]))).toEqual(AF.createJoin([
      AF.createExtend(left, part, str(upper(x))),
      AF.createExtend(right, part, str(upper(y))),
    ]));
  });

  it('should bind the parts of every key that operands generate, within a larger operation', () => {
    const generate = (term: RDF.Variable): Algebra.Operation => bindKey(
      bindKey(rows(term), key, stringOf(variable(term), text('!'))),
      otherKey,
      stringOf(text('a'), variable(term)),
    );
    const [ left, right ] = [ generate(x), generate(y) ];
    const otherPart = DF.variable('keyPart1');
    expect(equateParts(AF.createDistinct(AF.createJoin([ left, right ])))).toEqual(AF.createDistinct(AF.createJoin([
      AF.createExtend(AF.createExtend(left, part, str(variable(x))), otherPart, str(variable(x))),
      AF.createExtend(AF.createExtend(right, part, str(variable(y))), otherPart, str(variable(y))),
    ])));
  });

  it('should bind the part of a key in every operand that generates it, and keep the others', () => {
    const [ first, second, third ] = [ x, y, z ]
      .map(term => bindKey(rows(term), key, stringOf(text('stop '), variable(term))));
    const unrelated = rows(DF.variable('unrelated'));
    const otherwiseBound = rows(key);
    expect(equateParts(AF.createJoin([ unrelated, first, otherwiseBound, second, third ]))).toEqual(AF.createJoin([
      unrelated,
      AF.createExtend(first, part, str(variable(x))),
      otherwiseBound,
      AF.createExtend(second, part, str(variable(y))),
      AF.createExtend(third, part, str(variable(z))),
    ]));
  });

  it('should coin variables that the operation does not use', () => {
    const left = bindKey(rows(x, part), key, stringOf(text('stop '), variable(x)));
    const right = bindKey(rows(y), key, stringOf(text('stop '), variable(y)));
    const equated = <Algebra.Join> equateParts(AF.createJoin([ left, right ]));
    expect((<Algebra.Extend> equated.input[0]).variable).toEqual(DF.variable('keyPart1'));
  });

  describe('should keep a join', () => {
    /**
     * Check that the join of two operands that generate the key in their own way is kept as it is.
     * @param generate Gives the generator of the key over a variable.
     */
    function expectKept(generate: (term: RDF.Variable) => Algebra.Expression): void {
      const join = AF.createJoin([ bindKey(rows(x), key, generate(x)), bindKey(rows(y), key, generate(y)) ]);
      expect(equateParts(join)).toEqual(join);
    }

    it('on a key of several parts that can hold the text between them', () => {
      expectKept(term => stringOf(variable(term), text('-'), variable(z)));
    });

    it('on keys that are never the same term, which is for whoever prunes to tell', () => {
      const join = AF.createJoin([
        bindKey(rows(x), key, stringOf(text('stop '), variable(x))),
        bindKey(rows(y), key, stringOf(text('route '), variable(y))),
      ]);
      expect(equateParts(join)).toEqual(join);
    });

    it('on a key that an operand may leave unbound, which then joins with any key', () => {
      const join = AF.createJoin([
        bindKey(rows(x), key, stringOf(text('stop '), variable(x))),
        AF.createExtend(AF.createValues([ y ], [{}]), key, stringOf(text('stop '), variable(y))),
      ]);
      expect(equateParts(join)).toEqual(join);
    });

    it('on a key of one part only, which is the text of that part', () => {
      expectKept(term => stringOf(variable(term)));
    });

    it('on a key that an operand does not construct by a term generator', () => {
      expectKept(term => str(variable(term)));
      expectKept(term => AF.createNamedExpression(DF.namedNode('ex:opaque'), [ variable(term) ]));
      const join = AF.createJoin([ bindKey(rows(x), key, stringOf(text('stop '), variable(x))), rows(key) ]);
      expect(equateParts(join)).toEqual(join);
    });

    it('on a key that an operand constructs below another operation', () => {
      const join = AF.createJoin([
        bindKey(rows(x), key, stringOf(text('stop '), variable(x))),
        AF.createDistinct(bindKey(rows(y), key, stringOf(text('stop '), variable(y)))),
      ]);
      expect(equateParts(join)).toEqual(join);
    });

    it('on keys without parts, or with a part whose encoding no expression gives', () => {
      expectKept(() => stringOf(text('a')));
      expectKept(term => iriOf('uri', text('http://ex.org/stop/'), variable(term)));
    });

    it('on IRIs whose value may be the IRI itself or follow the base IRI', () => {
      // The base IRI followed by the fixed start starts with that fixed start, so two values may give one IRI
      expectKept(term => iriOf('unencoded-iri', text('http://ex.org/'), variable(term)));
      expectKept(term => iriOf('iri', variable(term)));
    });

    it('on variables that both operands bind without constructing them', () => {
      const join = AF.createJoin([ bindKey(rows(x), otherKey, variable(x)), bindKey(rows(y), otherKey, variable(y)) ]);
      expect(equateParts(join)).toEqual(join);
    });
  });
});
