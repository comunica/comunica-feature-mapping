import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { relativizeSourcePaths, toInstanceName, writeInstances } from '../lib/benchmarkInstances';

describe('benchmarkInstances', () => {
  describe('toInstanceName', () => {
    it('starts the name with the suite', () => {
      expect(toInstanceName('KROWN', 'joins#1')).toBe('KROWN - joins#1');
    });
  });

  describe('writeInstances', () => {
    it('writes the instances to instances.json in the output directory', () => {
      const outputDirectory = mkdtempSync(join(tmpdir(), 'instances-'));
      try {
        writeInstances(outputDirectory, [{ name: 'KROWN - a', mappingFile: 'a.ttl' }]);

        expect(JSON.parse(readFileSync(join(outputDirectory, 'instances.json'), 'utf8')))
          .toEqual([{ name: 'KROWN - a', mappingFile: 'a.ttl' }]);
      } finally {
        rmSync(outputDirectory, { recursive: true });
      }
    });
  });

  describe('relativizeSourcePaths', () => {
    it('makes the paths in the directory of the container relative', () => {
      const mapping = '[ rml:path "/data/shared/data1.csv" ], [ rml:path "/data/shared/data2.csv" ]';

      expect(relativizeSourcePaths(mapping, '/data/shared')).toBe('[ rml:path "data1.csv" ], [ rml:path "data2.csv" ]');
    });

    it('keeps other paths', () => {
      expect(relativizeSourcePaths('rml:path "/data/other/data.csv"', '/data/shared'))
        .toBe('rml:path "/data/other/data.csv"');
    });
  });
});
