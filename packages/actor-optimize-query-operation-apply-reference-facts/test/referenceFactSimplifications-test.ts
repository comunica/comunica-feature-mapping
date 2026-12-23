import type { Algebra } from '@comunica/utils-algebra';
import {
  createTransformationContext,
  datatypeInteger,
  datatypeString,
  FUNCTION_MAPPING_TO_LITERAL,
} from '@comunica/utils-mapping';
import type { Algebra as TraqulaAlgebra } from '@traqula/algebra-transformations-1-2';
import { mappingCall } from '../../utils-mapping/test/mappingCall';
import { readSingleValuedReferencesOnce } from '../lib/readSingleValuedReferencesOnce';
import { simplifyStringValues } from '../lib/simplifyStringValues';
import { AF, DF, mappingSourceOf, str, stringLiteralOf, termOf } from './expressionBuilders';

describe('the simplifications by facts', () => {
  const [ a, b, c, key ] = [ 'a', 'b', 'c', 'key' ].map(name => DF.variable(name));
  const references = [
    { variable: a, reference: 'id' },
    { variable: b, reference: 'name' },
    { variable: c, reference: 'id' },
  ];
  // A reference formulation of single xsd:string literals, and one that declares nothing
  const strings = mappingSourceOf('ex:Strings', references, {
    isSingleValued: true,
    naturalDatatypes: [ datatypeString.value ],
  });
  const lists = mappingSourceOf('ex:Lists', references, {});

  /**
   * Bind a key to an expression over the variables that an operation binds.
   * @param input The operation.
   * @param expression The expression of the key.
   * @return The operation.
   */
  function bindKey(input: Algebra.Operation, expression: Algebra.Expression): Algebra.Extend {
    return AF.createExtend(input, key, expression);
  }

  describe('readSingleValuedReferencesOnce', () => {
    it('should bind the other variables of a single-valued reference to copies of its representative', () => {
      const readOnce = { ...strings, references: references.slice(0, 2) };
      expect(readSingleValuedReferencesOnce(strings, AF)).toEqual(AF.createExtend(readOnce, c, termOf(a)));
    });

    it('should keep the variables of a reference that can have several values', () => {
      expect(readSingleValuedReferencesOnce(lists, AF)).toEqual(lists);
    });
  });

  describe('simplifyStringValues', () => {
    /**
     * Simplify the string values that an operation reads.
     * @param operation The operation.
     * @return The simplified operation.
     */
    function simplified(operation: Algebra.Operation): Algebra.Operation {
      return simplifyStringValues(createTransformationContext(AF), <TraqulaAlgebra.Operation> operation);
    }

    it('should replace a to-literal of xsd:string of one variable by the STR of that variable, anywhere', () => {
      const upper = (value: Algebra.Expression): Algebra.Expression => AF.createOperatorExpression('ucase', [ value ]);
      expect(simplified(bindKey(lists, upper(stringLiteralOf(a)))))
        .toEqual(bindKey(lists, upper(str(termOf(a)))));
    });

    it('should replace a to-literal of xsd:string of an opaque part by the STR of that part, innermost first', () => {
      const upper = AF.createOperatorExpression('ucase', [ stringLiteralOf(a) ]);
      expect(simplified(bindKey(lists, stringLiteralOf(upper))))
        .toEqual(bindKey(lists, str(AF.createOperatorExpression('ucase', [ str(termOf(a)) ]))));
    });

    it('should replace a to-literal of xsd:string of an xsd:string literal by that literal', () => {
      expect(simplified(bindKey(strings, stringLiteralOf(a)))).toEqual(bindKey(strings, termOf(a)));
    });

    it('should keep a to-literal of several parts, of fixed text only or of another datatype, and other calls', () => {
      const kept = [
        stringLiteralOf('stop ', a),
        stringLiteralOf('stop'),
        stringLiteralOf(a, b),
        mappingCall(FUNCTION_MAPPING_TO_LITERAL, datatypeInteger, a),
        AF.createNamedExpression(DF.namedNode('ex:other'), [ termOf(a) ]),
      ];
      for (const expression of kept) {
        expect(simplified(bindKey(lists, expression))).toEqual(bindKey(lists, expression));
      }
    });

    it('should replace the STR of a variable of xsd:string literals by the variable, in a BIND or FILTER', () => {
      expect(simplified(bindKey(strings, str(termOf(a))))).toEqual(bindKey(strings, termOf(a)));
      const filterOf = (value: Algebra.Expression): Algebra.Operation =>
        AF.createFilter(strings, AF.createOperatorExpression('sameterm', [ value, termOf(DF.literal('x')) ]));
      expect(simplified(filterOf(str(termOf(a))))).toEqual(filterOf(termOf(a)));
    });

    it('should replace the STR of a copy of such a variable, and nested STR calls, innermost first', () => {
      const copied = AF.createExtend(strings, key, termOf(a));
      expect(simplified(AF.createExtend(copied, b, str(str(termOf(key))))))
        .toEqual(AF.createExtend(copied, b, termOf(key)));
    });

    it('should keep the STR of a variable of other values, of a variable it does not know, and other operators', () => {
      for (const operation of [
        bindKey(lists, str(termOf(a))),
        bindKey(strings, str(termOf(DF.variable('unknown')))),
        bindKey(strings, AF.createOperatorExpression('ucase', [ termOf(a) ])),
        bindKey(strings, str(termOf(DF.literal('a')))),
      ]) {
        expect(simplified(operation)).toEqual(operation);
      }
    });

    it('should read the STR of a variable within an EXISTS by what the pattern of the EXISTS binds', () => {
      const readsString = (value: Algebra.Expression): Algebra.Expression =>
        AF.createOperatorExpression('sameterm', [ value, termOf(DF.literal('ex:o')) ]);
      const withinExists = (outer: Algebra.Operation, pattern: Algebra.Operation, value = str(termOf(a))):
      Algebra.Operation => AF.createFilter(outer, AF
        .createExistenceExpression(false, AF.createFilter(pattern, readsString(value))));
      // A pattern of the EXISTS that binds ?a otherwise keeps the STR, also where the outer ?a is an xsd:string literal
      const otherwise = withinExists(strings, AF.createPattern(b, DF.namedNode('ex:p'), a));
      expect(simplified(otherwise)).toEqual(otherwise);
      const outerWithoutA = AF.createPattern(key, DF.namedNode('ex:p'), key);
      expect(simplified(withinExists(outerWithoutA, strings)))
        .toEqual(withinExists(outerWithoutA, strings, termOf(a)));
      // The pattern does not change the value of an outer ?a, which may be any other term with that STR
      const outerA = AF.createPattern(key, DF.namedNode('ex:p'), a);
      for (const pattern of [
        AF.createExtend(lists, a, termOf(DF.literal('ex:o'))),
        AF.createUnion([ strings, AF.createPattern(key, DF.namedNode('ex:p'), key) ]),
      ]) {
        const boundAgain = withinExists(outerA, pattern);
        expect(simplified(boundAgain)).toEqual(boundAgain);
      }
    });

    it('should keep the STR of a variable that another operand of a join binds to other values', () => {
      const join = AF.createJoin([ strings, mappingSourceOf('ex:Lists', [ references[1] ], {}) ]);
      const readBoth = (stringOfA: Algebra.Expression): Algebra.Operation =>
        bindKey(join, AF.createOperatorExpression('concat', [ stringOfA, str(termOf(b)) ]));
      expect(simplified(readBoth(str(termOf(a))))).toEqual(readBoth(termOf(a)));
    });
  });
});
