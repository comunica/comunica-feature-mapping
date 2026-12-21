import { join, relative, resolve } from 'node:path';
import type { BenchmarkInstance, Measure } from '../lib/benchmarkRunner';
import {
  forkMeasurement,
  measureMaterialization,
  MeasurementTimeoutError,
  runBenchmarks,
} from '../lib/benchmarkRunner';
import { createMaterializedRmlStore } from '../lib/materializedRmlSources';

// Relative, as CI passes the directories of its checkouts
const repositoryDirectory = relative(process.cwd(), resolve(__dirname, '..', '..'));
const assetsDirectory = join(__dirname, 'assets');

describe('benchmarkRunner', () => {
  describe('measureMaterialization', () => {
    it('counts the quads of a mapping with sources relative to its directory', async() => {
      const measurement = await measureMaterialization(
        repositoryDirectory,
        join(assetsDirectory, 'people', 'mapping.rml.ttl'),
      );

      expect(measurement.quadCount).toBe(2);
      expect(measurement.durationMs).toBeGreaterThan(0);
    });

    it('loads the quads into a store', async() => {
      const store = await createMaterializedRmlStore();

      await expect(measureMaterialization(
        repositoryDirectory,
        join(assetsDirectory, 'people', 'mapping.rml.ttl'),
        store,
      )).resolves.toMatchObject({ quadCount: 2 });
      expect(store.size).toBe(2);
    });

    it('rejects if a source can not be read', async() => {
      await expect(measureMaterialization(
        repositoryDirectory,
        join(assetsDirectory, 'missing-source', 'mapping.rml.ttl'),
      )).rejects.toThrow('missing.csv');
    });
  });

  describe('forkMeasurement', () => {
    const childScript = join(assetsDirectory, 'measurement-child.cjs');
    const instance: BenchmarkInstance = { name: 'KROWN - a', mappingFile: 'mapping.ttl' };

    it('resolves to the measurement that the process sends', async() => {
      await expect(forkMeasurement(childScript, 'measure', instance, 10_000))
        .resolves.toEqual({ durationMs: 1, quadCount: 2 });
    });

    it('runs the process in the directory of the mapping', async() => {
      const mappingFile = relative(process.cwd(), join(assetsDirectory, 'people', 'mapping.rml.ttl'));

      await expect(forkMeasurement(childScript, 'measure-in-mapping-directory', { ...instance, mappingFile }, 10_000))
        .resolves.toEqual({ durationMs: 1, quadCount: 2 });
    });

    it('passes the instance to the process, with its mapping file resolved', async() => {
      const orderedInstance = { ...instance, loadIntoOrderedStore: true };

      await expect(forkMeasurement(childScript, 'echo-instance', orderedInstance, 10_000))
        .rejects.toThrow(JSON.stringify({ ...orderedInstance, mappingFile: resolve('mapping.ttl') }));
    });

    it('rejects with the error that the process sends', async() => {
      await expect(forkMeasurement(childScript, 'fail', instance, 10_000))
        .rejects.toThrow('Failed to materialize');
    });

    it('rejects if the process exits without a measurement', async() => {
      await expect(forkMeasurement(childScript, 'crash', instance, 10_000))
        .rejects.toThrow('Exited without a measurement, with code 3');
    });

    it('rejects with a timeout error and kills the process if it times out', async() => {
      const measurement = forkMeasurement(childScript, 'hang', instance, 100);

      await expect(measurement).rejects.toThrow(MeasurementTimeoutError);
      await expect(measurement).rejects.toMatchObject({ message: 'Timed out after 0.1 s', timeoutMs: 100 });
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
        return { durationMs: durations[calls.length - 1], quadCount: 1 };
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
          throw new Error('Failed to materialize');
        }
        return { durationMs: 1, quadCount: 1 };
      });

      await expect(runBenchmarks(instances, { head: 'head-dir' }, 3, measure)).resolves.toEqual({
        head: [
          { name: 'KROWN - a', unit: 'ms', value: 1, extra: 'Error: [false,true]' },
          { name: 'KROWN - b', unit: 'ms', value: null, extra: 'Error: [true]' },
        ],
      });
      expect(measure).toHaveBeenCalledTimes(3);
    });

    it('records the timeout of the round that timed out', async() => {
      const measure: Measure = async(directory, instance) => {
        if (instance.name === 'KROWN - b') {
          throw new MeasurementTimeoutError(120_000);
        }
        return { durationMs: 1, quadCount: 1 };
      };

      await expect(runBenchmarks(instances, { head: 'head-dir' }, 2, measure)).resolves.toEqual({
        head: [
          { name: 'KROWN - a', unit: 'ms', value: 1, extra: 'Error: [false,false]' },
          { name: 'KROWN - b', unit: 'ms', value: null, extra: 'Error: [true]', timedOutAfterMs: 120_000 },
        ],
      });
    });
  });
});
