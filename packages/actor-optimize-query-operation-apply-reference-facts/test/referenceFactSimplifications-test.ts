import type { IMappingReferenceFacts } from '@comunica/bus-resolve-mapping-source';
import type { Algebra } from '@comunica/utils-algebra';
import { MappingAlgebraFactory } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import type { RmlAlgebra } from '@traqula/algebra-rml-alpha';
import { XSD_STRING } from '@traqula/algebra-rml-alpha';
import { dropStrOfStringLiterals } from '../lib/dropStrOfStringLiterals';
import { readSingleValuedReferencesOnce } from '../lib/readSingleValuedReferencesOnce';
import type { ReferenceFactsGetter } from '../lib/ReferenceFactsGetter';
import { AF, DF, str, termOf } from './expressionBuilders';

const MAF = new MappingAlgebraFactory(DF);

describe('the simplifications by what a reference formulation declares', () => {
  const [ a, b, c, record, key ] = [ 'a', 'b', 'c', 'record', 'key' ].map(name => DF.variable(name));
  const strings: RmlAlgebra.LogicalSource = { sourceUrl: 'people.csv', referenceFormulation: 'ex:Strings' };
  const lists: RmlAlgebra.LogicalSource = { sourceUrl: 'people.json', referenceFormulation: 'ex:Lists' };
  const references = [
    { variable: a, reference: 'id' },
    { variable: b, reference: 'name' },
    { variable: c, reference: 'id' },
  ];

  /**
   * Declare the references of ex:Strings to be single-valued, of xsd:string literals, and nothing about any other.
   */
  const getReferenceFacts: ReferenceFactsGetter = ({ referenceFormulation }): IMappingReferenceFacts =>
    referenceFormulation === 'ex:Strings' ? { isSingleValued: true, naturalDatatype: XSD_STRING } : {};

  /**
   * Bind a key to an expression over the variables that an operation binds.
   * @param input The operation.
   * @param expression The expression of the key.
   * @return The operation.
   */
  function bindKey(input: Algebra.Operation, expression: Algebra.Expression): Algebra.Extend {
    return AF.createExtend(input, key, expression);
  }

  /**
   * Create a SOURCE operation.
   * @param logicalSource The logical source.
   * @param sourceReferences The references of the SOURCE operation.
   * @return The SOURCE operation, with the record variable.
   */
  function source(logicalSource: RmlAlgebra.LogicalSource, sourceReferences: typeof references): Algebra.Operation {
    return MAF.createMappingSource(logicalSource, sourceReferences, record);
  }

  /**
   * Bind a variable to a copy of another one.
   * @param input The operation.
   * @param variable The variable to bind.
   * @param copied The variable to copy.
   * @return The operation.
   */
  function copy(input: Algebra.Operation, variable: RDF.Variable, copied: RDF.Variable): Algebra.Extend {
    return AF.createExtend(input, variable, termOf(copied));
  }

  describe('readSingleValuedReferencesOnce', () => {
    const readBothIds = AF.createOperatorExpression('concat', [ termOf(a), termOf(c) ]);

    it('should bind the other variables of a single-valued reference to copies of its representative', () => {
      expect(readSingleValuedReferencesOnce(bindKey(source(strings, references), readBothIds), getReferenceFacts, AF))
        .toEqual(bindKey(copy(source(strings, references.slice(0, 2)), c, a), readBothIds));
    });

    it('should keep the variables of a reference that can have several values', () => {
      const operation = bindKey(source(lists, references), readBothIds);
      expect(readSingleValuedReferencesOnce(operation, getReferenceFacts, AF)).toEqual(operation);
    });
  });

  describe('dropStrOfStringLiterals', () => {
    it('should replace the STR of a variable of xsd:string literals by the variable, in a BIND or FILTER', () => {
      expect(dropStrOfStringLiterals(bindKey(source(strings, references), str(termOf(a))), getReferenceFacts))
        .toEqual(bindKey(source(strings, references), termOf(a)));
      const isX = (value: Algebra.Expression): Algebra.Expression =>
        AF.createOperatorExpression('sameterm', [ value, termOf(DF.literal('x')) ]);
      const filterOf = (value: Algebra.Expression): Algebra.Operation =>
        AF.createFilter(source(strings, references), isX(value));
      expect(dropStrOfStringLiterals(filterOf(str(termOf(a))), getReferenceFacts)).toEqual(filterOf(termOf(a)));
    });

    it('should replace the STR of a copy of such a variable', () => {
      const copied = copy(source(strings, references), key, a);
      expect(dropStrOfStringLiterals(AF.createExtend(copied, b, str(termOf(key))), getReferenceFacts))
        .toEqual(AF.createExtend(copied, b, termOf(key)));
    });

    it('should keep the STR of a variable of other values, or of a record variable', () => {
      const ofOtherDatatype = bindKey(source(lists, references), str(termOf(a)));
      expect(dropStrOfStringLiterals(ofOtherDatatype, getReferenceFacts)).toEqual(ofOtherDatatype);
      const ofRecord = bindKey(source(strings, references), str(termOf(record)));
      expect(dropStrOfStringLiterals(ofRecord, getReferenceFacts)).toEqual(ofRecord);
    });

    it('should replace nested STR calls too, innermost first', () => {
      const nested = bindKey(source(strings, references), str(str(termOf(a))));
      expect(dropStrOfStringLiterals(nested, getReferenceFacts))
        .toEqual(bindKey(source(strings, references), termOf(a)));
    });

    it('should keep other operators over a variable of xsd:string literals', () => {
      const otherOperator = bindKey(source(strings, references), AF.createOperatorExpression('ucase', [ termOf(a) ]));
      expect(dropStrOfStringLiterals(otherOperator, getReferenceFacts)).toEqual(otherOperator);
    });

    it('should keep the STR of a variable that another operand of a join binds to other values', () => {
      const join = AF.createJoin([ source(strings, references), MAF.createMappingSource(lists, [ references[1] ]) ]);
      const readBoth = (stringOfA: Algebra.Expression): Algebra.Operation =>
        bindKey(join, AF.createOperatorExpression('concat', [ stringOfA, str(termOf(b)) ]));
      expect(dropStrOfStringLiterals(readBoth(str(termOf(a))), getReferenceFacts)).toEqual(readBoth(termOf(a)));
    });
  });
});
