import type { IMappingReferenceFacts } from '@comunica/bus-resolve-mapping-source';
import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { MappingAlgebraFactory } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import type { RmlAlgebra } from '@traqula/algebra-rml-alpha';
import { XSD_STRING } from '@traqula/algebra-rml-alpha';
import { DataFactory } from 'rdf-data-factory';
import { dropStringConversionsOfStrings } from '../lib/dropStringConversionsOfStrings';
import type { ReferenceDescriber } from '../lib/ReferenceDescriber';
import { shareSingleValuedReferenceVariables } from '../lib/shareSingleValuedReferenceVariables';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
const MAF = new MappingAlgebraFactory(DF);

describe('the rewrites by what a reference formulation declares', () => {
  const [ a, b, c, record, key ] = [ 'a', 'b', 'c', 'record', 'key' ].map(name => DF.variable(name));
  const strings: RmlAlgebra.LogicalSource = { sourceUrl: 'people.csv', referenceFormulation: 'ex:Strings' };
  const lists: RmlAlgebra.LogicalSource = { sourceUrl: 'people.json', referenceFormulation: 'ex:Lists' };
  const references = [
    { variable: a, reference: 'id' },
    { variable: b, reference: 'name' },
    { variable: c, reference: 'id' },
  ];

  /**
   * Describe the references of ex:Strings as single xsd:string values, and declare nothing about any other.
   */
  const describeReference: ReferenceDescriber = ({ referenceFormulation }): IMappingReferenceFacts =>
    referenceFormulation === 'ex:Strings' ? { isSingleValued: true, valueDatatype: XSD_STRING } : {};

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

  describe('shareSingleValuedReferenceVariables', () => {
    const readBothIds = AF
      .createOperatorExpression('concat', [ AF.createTermExpression(a), AF.createTermExpression(c) ]);

    it('should rename the other variables of a single-valued reference to its first one', () => {
      expect(shareSingleValuedReferenceVariables(bindKey(strings, references, readBothIds), describeReference))
        .toEqual(bindKey(
          strings,
          references.slice(0, 2),
          AF.createOperatorExpression('concat', [ AF.createTermExpression(a), AF.createTermExpression(a) ]),
        ));
    });

    it('should keep the variables of a reference that can have several values', () => {
      const operation = bindKey(lists, references, readBothIds);
      expect(shareSingleValuedReferenceVariables(operation, describeReference)).toBe(operation);
    });
  });

  describe('dropStringConversionsOfStrings', () => {
    it('should replace the STR of a variable of xsd:string values by the variable', () => {
      expect(dropStringConversionsOfStrings(bindKey(strings, references, str(a)), describeReference))
        .toEqual(bindKey(strings, references, AF.createTermExpression(a)));
    });

    it('should keep the STR of a variable of other values', () => {
      const ofOtherDatatype = bindKey(lists, references, str(a));
      expect(dropStringConversionsOfStrings(ofOtherDatatype, describeReference)).toBe(ofOtherDatatype);
      // The position of a record is an xsd:integer
      const ofRecord = bindKey(strings, references, str(record));
      expect(dropStringConversionsOfStrings(ofRecord, describeReference)).toEqual(ofRecord);
    });

    it('should replace nested conversions too, innermost first', () => {
      const nested = bindKey(strings, references, AF.createOperatorExpression('str', [ str(a) ]));
      expect(dropStringConversionsOfStrings(nested, describeReference))
        .toEqual(bindKey(strings, references, AF.createTermExpression(a)));
    });

    it('should keep other operators over a variable of xsd:string values', () => {
      const otherOperator = bindKey(strings, references, AF.createOperatorExpression('ucase', [
        AF.createTermExpression(a),
      ]));
      expect(dropStringConversionsOfStrings(otherOperator, describeReference)).toEqual(otherOperator);
    });
  });

  it('should keep the STR of a variable that a SOURCE operation also binds to other values, or of a record', () => {
    const join = AF.createJoin([
      MAF.createMappingSource(strings, references, record),
      MAF.createMappingSource(lists, [ references[1] ]),
    ]);
    const readAll = (stringOfA: Algebra.Expression): Algebra.Operation => AF.createExtend(join, key, AF
      .createOperatorExpression('concat', [ stringOfA, str(b), str(record) ]));
    expect(dropStringConversionsOfStrings(readAll(str(a)), describeReference))
      .toEqual(readAll(AF.createTermExpression(a)));
  });
});
