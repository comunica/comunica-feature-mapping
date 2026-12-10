import { toGithubActionBenchmark } from '../lib/benchmarkHistory';

describe('benchmarkHistory', () => {
  describe('toGithubActionBenchmark', () => {
    it('gives the ratio of each duration to that on the reference commit', () => {
      expect(toGithubActionBenchmark(
        [{ name: 'KROWN - a', unit: 'ms', value: 1_500, extra: 'Error: [false]' }],
        [{ name: 'KROWN - a', unit: 'ms', value: 1_000, extra: 'Error: [false]' }],
        '3333333cccc',
        'CPU',
      )).toEqual({
        entries: [{
          name: 'KROWN - a vs 3333333',
          unit: 'ratio to reference',
          value: 1.5,
          extra: 'Current: 1500 ms, 3333333: 1000 ms\nMachine: CPU',
        }],
        omissions: [],
      });
    });

    it('counts a timeout as a duration of the timeout, on either commit', () => {
      expect(toGithubActionBenchmark(
        [
          { name: 'KROWN - a', unit: 'ms', value: null, extra: 'Error: [true]', timedOutAfterMs: 120_000 },
          { name: 'KROWN - b', unit: 'ms', value: 60_000, extra: 'Error: [false]' },
        ],
        [
          { name: 'KROWN - a', unit: 'ms', value: 1_000, extra: 'Error: [false]' },
          { name: 'KROWN - b', unit: 'ms', value: null, extra: 'Error: [true]', timedOutAfterMs: 120_000 },
        ],
        '3333333cccc',
        'CPU',
      )).toEqual({
        entries: [
          {
            name: 'KROWN - a vs 3333333',
            unit: 'ratio to reference',
            value: 120,
            extra: 'Current: timed out after 120000 ms, 3333333: 1000 ms\nMachine: CPU',
          },
          {
            name: 'KROWN - b vs 3333333',
            unit: 'ratio to reference',
            value: 0.5,
            extra: 'Current: 60000 ms, 3333333: timed out after 120000 ms\nMachine: CPU',
          },
        ],
        omissions: [],
      });
    });

    it('keeps the fastest measurement of an instance that timed out in a later round', () => {
      expect(toGithubActionBenchmark(
        [{ name: 'KROWN - a', unit: 'ms', value: 1_500, extra: 'Error: [false,true]', timedOutAfterMs: 120_000 }],
        [{ name: 'KROWN - a', unit: 'ms', value: 1_000, extra: 'Error: [false,false]' }],
        '3333333cccc',
        'CPU',
      ).entries).toEqual([
        expect.objectContaining({ value: 1.5, extra: 'Current: 1500 ms, 3333333: 1000 ms\nMachine: CPU' }),
      ]);
    });

    it('omits the instances that failed otherwise, or timed out on both commits, and says why', () => {
      expect(toGithubActionBenchmark(
        [
          { name: 'KROWN - a', unit: 'ms', value: null, extra: 'Error: [true]' },
          { name: 'KROWN - b', unit: 'ms', value: 1_000, extra: 'Error: [false]' },
          { name: 'KROWN - c', unit: 'ms', value: 1_000, extra: 'Error: [false]' },
          { name: 'KROWN - d', unit: 'ms', value: null, extra: 'Error: [true]', timedOutAfterMs: 120_000 },
        ],
        [
          { name: 'KROWN - a', unit: 'ms', value: 1_000, extra: 'Error: [false]' },
          { name: 'KROWN - b', unit: 'ms', value: null, extra: 'Error: [true]' },
          { name: 'KROWN - d', unit: 'ms', value: null, extra: 'Error: [true]', timedOutAfterMs: 120_000 },
        ],
        '3333333cccc',
        'CPU',
      )).toEqual({
        entries: [],
        omissions: [
          'The instance KROWN - a failed on the current commit',
          'The instance KROWN - b has no duration on 3333333',
          'The instance KROWN - c has no duration on 3333333',
          'The instance KROWN - d timed out on the current commit and on 3333333',
        ],
      });
    });
  });
});
