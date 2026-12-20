import type { IMappingReferenceFacts } from '@comunica/bus-resolve-mapping-source';
import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { MappingAlgebraFactory } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import type { RmlAlgebra } from '@traqula/algebra-rml-alpha';
import { XSD_STRING } from '@traqula/algebra-rml-alpha';
import { DataFactory } from 'rdf-data-factory';
import { dropStrOfStringLiterals } from '../lib/dropStrOfStringLiterals';
import { mergeVariablesOfSingleValuedReferences } from '../lib/mergeVariablesOfSingleValuedReferences';
import type { ReferenceFactsGetter } from '../lib/ReferenceFactsGetter';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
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
   * Create the STR of a variable.
   * @param variable The variable.
   * @return The expression.
   */
  function str(variable: RDF.Variable): Algebra.Expression {
    return AF.createOperatorExpression('str', [ AF.createTermExpression(variable) ]);
  }

  /**
   * Bind a key to an expression over the variables that a SOURCE operation binds to its references.
   * @param logicalSource The logical source.
   * @param sourceReferences The references of the SOURCE operation.
   * @param expression The expression of the key.
   * @return The operation.
   */
  function bindKey(
    logicalSource: RmlAlgebra.LogicalSource,
    sourceReferences: typeof references,
    expression: Algebra.Expression,
  ): Algebra.Extend {
    return AF.createExtend(MAF.createMappingSource(logicalSource, sourceReferences, record), key, expression);
  }

  describe('mergeVariablesOfSingleValuedReferences', () => {
    const readBothIds = AF
      .createOperatorExpression('concat', [ AF.createTermExpression(a), AF.createTermExpression(c) ]);

    it('should rename the variables of a single-valued reference to their representative, the first one', () => {
      expect(mergeVariablesOfSingleValuedReferences(bindKey(strings, references, readBothIds), getReferenceFacts))
        .toEqual(bindKey(
          strings,
          references.slice(0, 2),
          AF.createOperatorExpression('concat', [ AF.createTermExpression(a), AF.createTermExpression(a) ]),
        ));
    });

    it('should keep the variables of a reference that can have several values', () => {
      const operation = bindKey(lists, references, readBothIds);
      expect(mergeVariablesOfSingleValuedReferences(operation, getReferenceFacts)).toBe(operation);
    });
  });

  describe('dropStrOfStringLiterals', () => {
    it('should replace the STR of a variable of xsd:string values by the variable', () => {
      expect(dropStrOfStringLiterals(bindKey(strings, references, str(a)), getReferenceFacts))
        .toEqual(bindKey(strings, references, AF.createTermExpression(a)));
    });

    it('should keep the STR of a variable of other values', () => {
      const ofOtherDatatype = bindKey(lists, references, str(a));
      expect(dropStrOfStringLiterals(ofOtherDatatype, getReferenceFacts)).toBe(ofOtherDatatype);
      // The position of a record is an xsd:integer
      const ofRecord = bindKey(strings, references, str(record));
      expect(dropStrOfStringLiterals(ofRecord, getReferenceFacts)).toEqual(ofRecord);
    });

    it('should replace nested STR calls too, innermost first', () => {
      const nested = bindKey(strings, references, AF.createOperatorExpression('str', [ str(a) ]));
      expect(dropStrOfStringLiterals(nested, getReferenceFacts))
        .toEqual(bindKey(strings, references, AF.createTermExpression(a)));
    });

    it('should keep other operators over a variable of xsd:string values', () => {
      const otherOperator = bindKey(strings, references, AF.createOperatorExpression('ucase', [
        AF.createTermExpression(a),
      ]));
      expect(dropStrOfStringLiterals(otherOperator, getReferenceFacts)).toEqual(otherOperator);
    });
  });

  it('should keep the STR of a variable also bound to other values, or of a record variable', () => {
    const join = AF.createJoin([
      MAF.createMappingSource(strings, references, record),
      MAF.createMappingSource(lists, [ references[1] ]),
    ]);
    const readAll = (stringOfA: Algebra.Expression): Algebra.Operation => AF.createExtend(join, key, AF
      .createOperatorExpression('concat', [ stringOfA, str(b), str(record) ]));
    expect(dropStrOfStringLiterals(readAll(str(a)), getReferenceFacts))
      .toEqual(readAll(AF.createTermExpression(a)));
  });
});
