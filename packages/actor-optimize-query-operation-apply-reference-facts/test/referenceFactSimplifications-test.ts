import type { Algebra } from '@comunica/utils-algebra';
import { datatypeInteger, datatypeString, FUNCTION_MAPPING_TO_LITERAL } from '@comunica/utils-mapping';
import { mappingCall } from '../../utils-mapping/test/mappingCall';
import { dropStrOfStringLiterals } from '../lib/dropStrOfStringLiterals';
import { readSingleValuedReferencesOnce } from '../lib/readSingleValuedReferencesOnce';
import { simplifyStringLiteralGeneratorsOfOneVariable } from '../lib/simplifyStringLiteralGeneratorsOfOneVariable';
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
    naturalDatatype: datatypeString.value,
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
    const readBothIds = AF.createOperatorExpression('concat', [ termOf(a), termOf(c) ]);

    it('should bind the other variables of a single-valued reference to copies of its representative', () => {
      const readOnce = { ...strings, references: references.slice(0, 2) };
      expect(readSingleValuedReferencesOnce(bindKey(strings, readBothIds), AF))
        .toEqual(bindKey(AF.createExtend(readOnce, c, termOf(a)), readBothIds));
    });

    it('should keep the variables of a reference that can have several values', () => {
      const operation = bindKey(lists, readBothIds);
      expect(readSingleValuedReferencesOnce(operation, AF)).toEqual(operation);
    });
  });

  describe('simplifyStringLiteralGeneratorsOfOneVariable', () => {
    it('should replace a to-literal of xsd:string of one variable by the STR of that variable, anywhere', () => {
      const upper = (value: Algebra.Expression): Algebra.Expression => AF.createOperatorExpression('ucase', [ value ]);
      expect(simplifyStringLiteralGeneratorsOfOneVariable(bindKey(lists, upper(stringLiteralOf(a))), AF))
        .toEqual(bindKey(lists, upper(str(termOf(a)))));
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
        expect(simplifyStringLiteralGeneratorsOfOneVariable(bindKey(lists, expression), AF))
          .toEqual(bindKey(lists, expression));
      }
    });
  });

  describe('dropStrOfStringLiterals', () => {
    it('should replace the STR of a variable of xsd:string literals by the variable, in a BIND or FILTER', () => {
      expect(dropStrOfStringLiterals(bindKey(strings, str(termOf(a))))).toEqual(bindKey(strings, termOf(a)));
      const filterOf = (value: Algebra.Expression): Algebra.Operation =>
        AF.createFilter(strings, AF.createOperatorExpression('sameterm', [ value, termOf(DF.literal('x')) ]));
      expect(dropStrOfStringLiterals(filterOf(str(termOf(a))))).toEqual(filterOf(termOf(a)));
    });

    it('should replace the STR of a copy of such a variable, and nested STR calls, innermost first', () => {
      const copied = AF.createExtend(strings, key, termOf(a));
      expect(dropStrOfStringLiterals(AF.createExtend(copied, b, str(str(termOf(key))))))
        .toEqual(AF.createExtend(copied, b, termOf(key)));
    });

    it('should keep the STR of a variable of other values, of a variable it does not know, and other operators', () => {
      for (const operation of [
        bindKey(lists, str(termOf(a))),
        bindKey(strings, str(termOf(DF.variable('unknown')))),
        bindKey(strings, AF.createOperatorExpression('ucase', [ termOf(a) ])),
        bindKey(strings, str(termOf(DF.literal('a')))),
      ]) {
        expect(dropStrOfStringLiterals(operation)).toEqual(operation);
      }
    });

    it('should read the STR of a variable within an EXISTS by what the pattern of the EXISTS binds', () => {
      const readsString = (value: Algebra.Expression): Algebra.Expression =>
        AF.createOperatorExpression('sameterm', [ value, termOf(DF.literal('ex:o')) ]);
      const withinExists = (pattern: Algebra.Operation): Algebra.Operation => AF.createFilter(strings, AF
        .createExistenceExpression(false, AF.createFilter(pattern, readsString(str(termOf(a))))));
      // A pattern of the EXISTS that binds ?a otherwise keeps the STR, also where the outer ?a is an xsd:string literal
      const otherwise = withinExists(AF.createPattern(b, DF.namedNode('ex:p'), a));
      expect(dropStrOfStringLiterals(otherwise)).toEqual(otherwise);
      const ofStrings = AF.createFilter(strings, readsString(termOf(a)));
      expect(dropStrOfStringLiterals(withinExists(strings)))
        .toEqual(AF.createFilter(strings, AF.createExistenceExpression(false, ofStrings)));
    });

    it('should keep the STR of a variable that another operand of a join binds to other values', () => {
      const join = AF.createJoin([ strings, mappingSourceOf('ex:Lists', [ references[1] ], {}) ]);
      const readBoth = (stringOfA: Algebra.Expression): Algebra.Operation =>
        bindKey(join, AF.createOperatorExpression('concat', [ stringOfA, str(termOf(b)) ]));
      expect(dropStrOfStringLiterals(readBoth(str(termOf(a))))).toEqual(readBoth(termOf(a)));
    });
  });
});
