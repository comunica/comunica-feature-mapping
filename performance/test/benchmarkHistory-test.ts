import { toGithubActionBenchmark } from '../lib/benchmarkHistory';

describe('benchmarkHistory', () => {
  describe('toGithubActionBenchmark', () => {
    it('gives the ratio of each duration to that on the reference commit', () => {
      expect(toGithubActionBenchmark(
        [{ name: 'KROWN - a', unit: 'ms', value: 1_500, extra: 'Error: [false]' }],
        [{ name: 'KROWN - a', unit: 'ms', value: 1_000, extra: 'Error: [false]' }],
        '3333333cccc',
        'CPU',
      )).toEqual([{
        name: 'KROWN - a vs 3333333',
        unit: 'ratio to reference',
        value: 1.5,
        extra: 'Current: 1500 ms, 3333333: 1000 ms\nMachine: CPU',
      }]);
    });

    it('throws on an instance that failed on the current commit only', () => {
      expect(() => toGithubActionBenchmark(
        [{ name: 'KROWN - a', unit: 'ms', value: null, extra: 'Error: [true]' }],
        [{ name: 'KROWN - a', unit: 'ms', value: 1_000, extra: 'Error: [false]' }],
        '3333333cccc',
        'CPU',
      )).toThrow('The instance KROWN - a failed on the current commit, but not on 3333333');
    });

    it('throws on an instance without an entry of the current commit, as psbr leaves out failed queries', () => {
      expect(() => toGithubActionBenchmark(
        [],
        [{ name: 'GTFS - q1', unit: 'ms', value: 1_000, extra: 'Error: [false]' }],
        '3333333cccc',
        'CPU',
      )).toThrow('The instance GTFS - q1 failed on the current commit, but not on 3333333');
    });

    it('leaves out instances that failed on the reference commit, entries in other units, and new instances', () => {
      expect(toGithubActionBenchmark(
        [
          { name: 'KROWN - a', unit: 'ms', value: 1_000, extra: 'Error: [false]' },
          { name: 'GTFS - failed queries', unit: 'failed instantiations', value: 0, extra: 'None' },
          { name: 'KROWN - b', unit: 'ms', value: 1_000, extra: 'Error: [false]' },
        ],
        [
          { name: 'KROWN - a', unit: 'ms', value: null, extra: 'Error: [true]' },
          { name: 'GTFS - failed queries', unit: 'failed instantiations', value: 1, extra: 'q1: 1/1 failed' },
        ],
        '3333333cccc',
        'CPU',
      )).toEqual([]);
    });
  });
});
