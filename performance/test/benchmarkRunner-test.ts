import { join, relative, resolve } from 'node:path';
import type { BenchmarkInstance, Measure } from '../lib/benchmarkRunner';
import { forkMeasurement, measureInstance, runBenchmarks } from '../lib/benchmarkRunner';

// Relative, as CI passes the directories of its checkouts
const repositoryDirectory = relative(process.cwd(), resolve(__dirname, '..', '..'));
const assetsDirectory = join(__dirname, 'assets');

describe('benchmarkRunner', () => {
  describe('measureInstance', () => {
    const mappingFile = join(assetsDirectory, 'people', 'mapping.rml.ttl');

    it('counts the quads of a mapping with sources relative to its directory', async() => {
      const measurement = await measureInstance(repositoryDirectory, { name: 'people', mappingFile });

      expect(measurement.resultCount).toBe(2);
      expect(measurement.durationMs).toBeGreaterThan(0);
    });

    it('counts the solutions of a query over a mapping', async() => {
      const queryFile = join(assetsDirectory, 'people', 'names.rq');
      const measurement = await measureInstance(repositoryDirectory, { name: 'people', mappingFile, queryFile });

      expect(measurement.resultCount).toBe(2);
      expect(measurement.durationMs).toBeGreaterThan(0);
    });

    it('rejects if a source can not be read', async() => {
      await expect(measureInstance(repositoryDirectory, {
        name: 'missing source',
        mappingFile: join(assetsDirectory, 'missing-source', 'mapping.rml.ttl'),
      })).rejects.toThrow('missing.csv');
    });
  });

  describe('forkMeasurement', () => {
    const childScript = join(assetsDirectory, 'measurement-child.cjs');
    const instance: BenchmarkInstance = { name: 'a', mappingFile: 'mapping.ttl' };

    it('resolves to the measurement that the process sends', async() => {
      await expect(forkMeasurement(childScript, 'measure', instance, 10_000))
        .resolves.toEqual({ durationMs: 1, resultCount: 2 });
    });

    it('runs the process in the directory of the mapping, with absolute paths', async() => {
      const peopleDirectory = relative(process.cwd(), join(assetsDirectory, 'people'));
      const mappingFile = join(peopleDirectory, 'mapping.rml.ttl');
      const queryFile = join(peopleDirectory, 'names.rq');
      const peopleInstance = { name: 'a', mappingFile, queryFile };

      await expect(forkMeasurement(childScript, 'measure-in-mapping-directory', peopleInstance, 10_000))
        .resolves.toEqual({ durationMs: 1, resultCount: 2 });
    });

    it('rejects with the error that the process sends', async() => {
      await expect(forkMeasurement(childScript, 'fail', instance, 10_000))
        .rejects.toThrow('Failed to materialize');
    });

    it('rejects if the process exits without a measurement', async() => {
      await expect(forkMeasurement(childScript, 'crash', instance, 10_000))
        .rejects.toThrow('Exited without a measurement, with code 3');
    });

    it('rejects and kills the process if it times out', async() => {
      await expect(forkMeasurement(childScript, 'hang', instance, 100))
        .rejects.toThrow('Timed out after 0.1 s');
    });
  });

  describe('runBenchmarks', () => {
    const instances: BenchmarkInstance[] = [
      { name: 'KROWN - a', mappingFile: 'a.ttl' },
      { name: 'KROWN - b', mappingFile: 'b.ttl' },
    ];

    it('alternates the order of the repositories per round, and keeps the fastest measurement', async() => {
      const durations = [ 5, 6, 7, 8, 4, 9, 3, 10 ];
      const calls: string[] = [];
      const measure: Measure = async(directory, instance) => {
        calls.push(`${directory} ${instance.name}`);
        return { durationMs: durations[calls.length - 1], resultCount: 1 };
      };

      await expect(runBenchmarks(instances, { head: 'head-dir', base: 'base-dir' }, 2, measure)).resolves.toEqual({
        head: [
          { name: 'KROWN - a', unit: 'ms', value: 5, extra: 'Error: [false,false]' },
          { name: 'KROWN - b', unit: 'ms', value: 7, extra: 'Error: [false,false]' },
        ],
        base: [
          { name: 'KROWN - a', unit: 'ms', value: 4, extra: 'Error: [false,false]' },
          { name: 'KROWN - b', unit: 'ms', value: 3, extra: 'Error: [false,false]' },
        ],
      });
      expect(calls).toEqual([
        'head-dir KROWN - a',
        'base-dir KROWN - a',
        'head-dir KROWN - b',
        'base-dir KROWN - b',
        'base-dir KROWN - a',
        'head-dir KROWN - a',
        'base-dir KROWN - b',
        'head-dir KROWN - b',
      ]);
    });

    it('records the failure of each round, keeps earlier measurements, and stops at the first failure', async() => {
      const measure = jest.fn<ReturnType<Measure>, Parameters<Measure>>(async(directory, instance) => {
        if (instance.name === 'KROWN - b' || measure.mock.calls.length > 1) {
          throw new Error('Timed out');
        }
        return { durationMs: 1, resultCount: 1 };
      });

      await expect(runBenchmarks(instances, { head: 'head-dir' }, 3, measure)).resolves.toEqual({
        head: [
          { name: 'KROWN - a', unit: 'ms', value: 1, extra: 'Error: [false,true]' },
          { name: 'KROWN - b', unit: 'ms', value: null, extra: 'Error: [true]' },
        ],
      });
      expect(measure).toHaveBeenCalledTimes(3);
    });
  });
});
