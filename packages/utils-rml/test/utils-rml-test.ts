import { ActionContext } from '@comunica/core';
import { algebraUtils, AlgebraFactory } from '@comunica/utils-algebra';
import { DataFactory } from 'rdf-data-factory';
import {
  FUNCTION_INTERNAL_BLANK_NODE,
  FUNCTION_RML_TEMPLATE_IRI,
  FUNCTION_RML_TO_IRI,
  KeysQueryParseRml,
  RmlAlgebraFactory,
  TypesRml,
} from '../lib';

const DF = new DataFactory();
const RAF = new RmlAlgebraFactory();

describe('utils-rml', () => {
  describe('RmlAlgebraFactory', () => {
    it('should create a logical source with an iterator', () => {
      const references = [{ variable: DF.variable('v'), reference: 'r' }];
      expect(RAF.createRmlLogicalSource('data.json', 'ex:JSONPath', references, '$.items[*]')).toEqual({
        type: TypesRml.RML_LOGICAL_SOURCE,
        sourceUrl: 'data.json',
        referenceFormulation: 'ex:JSONPath',
        iterator: '$.items[*]',
        references,
      });
    });

    it('should create a logical source without an iterator', () => {
      const source = RAF.createRmlLogicalSource('data.csv', 'ex:CSV', []);
      expect(source.iterator).toBeUndefined();
      expect(source.references).toEqual([]);
    });

    it('should be copied by the algebra transformer of Comunica without breaking its terms or metadata', () => {
      const AF = new AlgebraFactory(DF);
      const variable = DF.variable('v');
      const source = RAF.createRmlLogicalSource('data.csv', 'ex:CSV', [{ variable, reference: 'r' }]);
      // Metadata often holds actors, which have cyclic references and must not be traversed
      const cyclicMetadata: Record<string, unknown> = {};
      cyclicMetadata.self = cyclicMetadata;
      source.metadata = cyclicMetadata;

      const copy = <any> algebraUtils.mapOperation(AF.createJoin([ source, source ]), {});
      expect(copy.input[0]).not.toBe(source);
      expect(copy.input[0].type).toBe(TypesRml.RML_LOGICAL_SOURCE);
      expect(copy.input[0].references[0].reference).toBe('r');
      expect(copy.input[0].references[0].variable.equals(variable)).toBe(true);
      expect(copy.input[0].metadata.self).toBe(cyclicMetadata);
    });
  });

  describe('KeysQueryParseRml', () => {
    it('should define the mapping directory key', () => {
      const context = new ActionContext({ [KeysQueryParseRml.mappingDirectory.name]: 'file:///mappings/' });
      expect(context.get(KeysQueryParseRml.mappingDirectory)).toBe('file:///mappings/');
      expect(KeysQueryParseRml.mappingDirectory.name).toBe('@comunica/actor-query-parse-rml:mappingDirectory');
    });
  });

  describe('function names', () => {
    it('should be unique internal IRIs', () => {
      const names = [ FUNCTION_INTERNAL_BLANK_NODE, FUNCTION_RML_TO_IRI, FUNCTION_RML_TEMPLATE_IRI ];
      expect(new Set(names).size).toBe(3);
      expect(names.every(name => name.startsWith('internal://'))).toBe(true);
    });
  });
});
