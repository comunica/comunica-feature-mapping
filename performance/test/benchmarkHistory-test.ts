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

    it('leaves out an instance that failed on both commits', () => {
      expect(toGithubActionBenchmark(
        [{ name: 'KROWN - a', unit: 'ms', value: null, extra: 'Error: [true]' }],
        [{ name: 'KROWN - a', unit: 'ms', value: null, extra: 'Error: [true]' }],
        '3333333cccc',
        'CPU',
      )).toEqual([]);
    });

    it('throws on an instance without an entry of the reference commit', () => {
      expect(() => toGithubActionBenchmark(
        [{ name: 'KROWN - a', unit: 'ms', value: 1_000, extra: 'Error: [false]' }],
        [],
        '3333333cccc',
        'CPU',
      )).toThrow('The instance KROWN - a has no entry of 3333333');
    });
  });
});
