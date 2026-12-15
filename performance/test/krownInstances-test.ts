import type { KrownScenarioConfig } from '../lib/krownInstances';
import {
  canonicalizeMapping,
  KROWN_ENGINE_NAME,
  relativizeSourcePaths,
  selectKrownInstances,
} from '../lib/krownInstances';

describe('krownInstances', () => {
  describe('selectKrownInstances', () => {
    const rawConfig = {
      name: 'Raw',
      instances: [
        { '@id': 'http://example.com/new-rml-benchmark/raw#1', parameters: { members: 1, engine: 'TODO' }},
        { '@id': 'http://example.com/new-rml-benchmark/raw#2', parameters: { members: 2, engine: 'TODO' }},
      ],
    };
    const joinConfig = {
      name: 'Joins',
      instances: [{ '@id': 'http://example.com/new-rml-benchmark/joins#1', parameters: { percentage: 50 }}],
    };
    const configs: KrownScenarioConfig[] = [ rawConfig, joinConfig ];

    it('puts each instance in a configuration of its own, with the engine name, in the order of the names', () => {
      expect(selectKrownInstances(configs, [ 'joins#1', 'raw#2' ])).toEqual([
        [ 'joins#1', {
          name: 'Joins',
          instances: [{
            '@id': 'http://example.com/new-rml-benchmark/joins#1',
            parameters: { percentage: 50, engine: KROWN_ENGINE_NAME },
          }],
        }],
        [ 'raw#2', {
          name: 'Raw',
          instances: [{
            '@id': 'http://example.com/new-rml-benchmark/raw#2',
            parameters: { members: 2, engine: KROWN_ENGINE_NAME },
          }],
        }],
      ]);
    });

    it('leaves the configurations unchanged', () => {
      selectKrownInstances(configs, [ 'raw#1' ]);

      expect(rawConfig.instances[0].parameters.engine).toBe('TODO');
    });

    it('throws on an instance in no configuration', () => {
      expect(() => selectKrownInstances(configs, [ 'raw#3' ]))
        .toThrow('The KROWN instance raw#3 is in no scenario configuration');
    });
  });

  describe('relativizeSourcePaths', () => {
    it('makes the paths in the directory of the KROWN containers relative', () => {
      expect(relativizeSourcePaths('[ rml:path "/data/shared/data1.csv" ], [ rml:path "/data/shared/data2.csv" ]'))
        .toBe('[ rml:path "data1.csv" ], [ rml:path "data2.csv" ]');
    });

    it('keeps other paths', () => {
      expect(relativizeSourcePaths('rml:path "/data/other/data.csv"')).toBe('rml:path "/data/other/data.csv"');
    });
  });

  describe('canonicalizeMapping', () => {
    const prefixes = '@prefix rml: <http://w3id.org/rml/> .\n';
    const canonical = `@prefix rml: <http://w3id.org/rml/>.

<http://ex.com/#TriplesMap> rml:predicateObjectMap _:c14n0, _:c14n1.
_:c14n0 rml:reference "p2".
_:c14n1 rml:reference "p1".
`;

    it('labels the blank nodes canonically, and orders the quads by them', async() => {
      await expect(canonicalizeMapping(`${prefixes}<http://ex.com/#TriplesMap> rml:predicateObjectMap \
[ rml:reference "p2" ], [ rml:reference "p1" ] .`)).resolves.toBe(canonical);
      await expect(canonicalizeMapping(`${prefixes}<http://ex.com/#TriplesMap> rml:predicateObjectMap _:b, _:a .
_:a rml:reference "p1" . _:b rml:reference "p2" .`)).resolves.toBe(canonical);
    });

    it('rejects a mapping that is not Turtle', async() => {
      await expect(canonicalizeMapping('rml:path')).rejects.toThrow('Undefined prefix');
    });
  });
});
