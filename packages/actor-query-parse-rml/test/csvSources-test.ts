import { AlgebraFactory } from '@comunica/utils-algebra';
import { MappingAlgebraFactory } from '@comunica/utils-mapping';
import type { RmlAlgebra } from '@traqula/algebra-rml-alpha';
import { RmlVocabulary } from '@traqula/algebra-rml-alpha';
import { DataFactory } from 'rdf-data-factory';
import { getCsvValueVariableNames, shareCsvColumnVariables } from '../lib/csvSources';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
const MAF = new MappingAlgebraFactory(DF);

describe('csvSources', () => {
  const [ a, b, c, record ] = [ 'a', 'b', 'c', 'record' ].map(name => DF.variable(name));
  const csv: RmlAlgebra.LogicalSource = { sourceUrl: 'people.csv', referenceFormulation: RmlVocabulary.CSV };
  const json: RmlAlgebra.LogicalSource = { sourceUrl: 'people.json', referenceFormulation: 'http://w3id.org/rml/JSONPath', iterator: '$[*]' };
  const references = [
    { variable: a, reference: 'id' },
    { variable: b, reference: 'name' },
    { variable: c, reference: 'id' },
  ];

  /**
   * Read the variables of a SOURCE operation with an expression over them.
   * @param logicalSource The logical source.
   * @return The operation.
   */
  function readIds(logicalSource: RmlAlgebra.LogicalSource): ReturnType<typeof AF.createExtend> {
    return AF.createExtend(
      MAF.createMappingSource(logicalSource, references, record),
      DF.variable('ids'),
      AF.createOperatorExpression('concat', [ AF.createTermExpression(a), AF.createTermExpression(c) ]),
    );
  }

  describe('shareCsvColumnVariables', () => {
    it('should rename the other variables of a CSV column to its first one', () => {
      expect(shareCsvColumnVariables(readIds(csv))).toEqual(AF.createExtend(
        MAF.createMappingSource(csv, references.slice(0, 2), record),
        DF.variable('ids'),
        AF.createOperatorExpression('concat', [ AF.createTermExpression(a), AF.createTermExpression(a) ]),
      ));
    });

    it('should keep the variables of a reference formulation with several values per reference', () => {
      expect(shareCsvColumnVariables(readIds(json))).toEqual(readIds(json));
    });
  });

  describe('getCsvValueVariableNames', () => {
    it('should get the variables of the columns of CSV sources only', () => {
      expect(getCsvValueVariableNames(AF.createJoin([ readIds(csv), MAF.createMappingSource(json, [
        { variable: DF.variable('d'), reference: '$.id' },
      ]) ]))).toEqual(new Set([ 'a', 'b', 'c' ]));
    });
  });
});
