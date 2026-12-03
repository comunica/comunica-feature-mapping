import { ActionContext } from '@comunica/core';
import { algebraUtils, AlgebraFactory } from '@comunica/utils-algebra';
import { DataFactory } from 'rdf-data-factory';
import {
  encodeForIri,
  encodeForUri,
  FUNCTION_INTERNAL_BLANK_NODE,
  FUNCTION_MAPPING_IRI_SAFE,
  FUNCTION_MAPPING_TO_IRI,
  KeysQueryParseMapping,
  MappingAlgebraFactory,
  TypesMapping,
} from '../lib';

const DF = new DataFactory();
const RAF = new MappingAlgebraFactory();

describe('utils-mapping', () => {
  describe('MappingAlgebraFactory', () => {
    it('should create a logical source with an iterator', () => {
      const references = [{ variable: DF.variable('v'), reference: 'r' }];
      expect(RAF.createMappingSource('data.json', 'ex:JSONPath', references, '$.items[*]')).toEqual({
        type: TypesMapping.MAPPING_SOURCE,
        sourceUrl: 'data.json',
        referenceFormulation: 'ex:JSONPath',
        iterator: '$.items[*]',
        references,
      });
    });

    it('should create a logical source without an iterator', () => {
      const source = RAF.createMappingSource('data.csv', 'ex:CSV', []);
      expect(source.iterator).toBeUndefined();
      expect(source.references).toEqual([]);
    });

    it('should be copied by the algebra transformer of Comunica without breaking its terms or metadata', () => {
      const AF = new AlgebraFactory(DF);
      const variable = DF.variable('v');
      const source = RAF.createMappingSource('data.csv', 'ex:CSV', [{ variable, reference: 'r' }]);
      // Metadata often holds actors, which have cyclic references and must not be traversed
      const cyclicMetadata: Record<string, unknown> = {};
      cyclicMetadata.self = cyclicMetadata;
      source.metadata = cyclicMetadata;

      const copy = <any> algebraUtils.mapOperation(AF.createJoin([ source, source ]), {});
      expect(copy.input[0]).not.toBe(source);
      expect(copy.input[0].type).toBe(TypesMapping.MAPPING_SOURCE);
      expect(copy.input[0].references[0].reference).toBe('r');
      expect(copy.input[0].references[0].variable.equals(variable)).toBe(true);
      expect(copy.input[0].metadata.self).toBe(cyclicMetadata);
    });
  });

  describe('KeysQueryParseMapping', () => {
    it('should define the mapping directory key', () => {
      const context = new ActionContext({ [KeysQueryParseMapping.mappingDirectory.name]: 'file:///mappings/' });
      expect(context.get(KeysQueryParseMapping.mappingDirectory)).toBe('file:///mappings/');
      expect(KeysQueryParseMapping.mappingDirectory.name).toBe('@comunica/actor-query-parse-rml:mappingDirectory');
    });
  });

  describe('function names', () => {
    it('should be unique internal IRIs', () => {
      const names = [ FUNCTION_INTERNAL_BLANK_NODE, FUNCTION_MAPPING_TO_IRI, FUNCTION_MAPPING_IRI_SAFE ];
      expect(new Set(names).size).toBe(3);
      expect(names.every(name => name.startsWith('internal://'))).toBe(true);
    });
  });

  describe('encodeForIri', () => {
    it('should percent-encode reserved characters, and keep unreserved and non-ASCII characters', () => {
      expect(encodeForIri('Zoë Krüger/a-b_c.d~e?(1)')).toBe('Zoë%20Krüger%2Fa-b_c.d~e%3F%281%29');
      expect(encodeForIri('a b c')).toBe('a%20b%20c');
    });
  });

  describe('encodeForUri', () => {
    it('should percent-encode everything but unreserved ASCII characters', () => {
      expect(encodeForUri('Zoë a/b!\'()*-_.~')).toBe('Zo%C3%AB%20a%2Fb%21%27%28%29%2A-_.~');
    });

    it('should encode a lone surrogate as the replacement character, as encodeForIri does', () => {
      expect(encodeForUri('a\uD800')).toBe('a%EF%BF%BD');
      expect(encodeForIri('a\uD800')).toBe('a%EF%BF%BD');
    });
  });
});
