import { toGithubActionBenchmark } from '../lib/benchmarkHistory';

describe('benchmarkHistory', () => {
  describe('toGithubActionBenchmark', () => {
    const references = {
      '3333333cccc': [ 'KROWN - a', 'KROWN - b', 'KROWN - c', 'KROWN - d', 'GTFS - q1', 'GTFS - q2' ],
    };
    const noOmissions = { name: 'Omitted instances vs 3333333', unit: 'instances', value: 0, extra: '' };

    it('gives the ratio of each duration to that on the reference commit', () => {
      expect(toGithubActionBenchmark(
        [{ name: 'KROWN - a', unit: 'ms', value: 1_500, extra: 'Error: [false]' }],
        [{ name: 'KROWN - a', unit: 'ms', value: 1_000, extra: 'Error: [false]' }],
        references,
        'CPU',
      )).toEqual([
        {
          name: 'KROWN - a vs 3333333',
          unit: 'ratio to reference',
          value: 1.5,
          extra: 'Current: 1500 ms, 3333333: 1000 ms\nMachine: CPU',
        },
        noOmissions,
      ]);
    });

    it('counts a timeout as a duration of the timeout, on either commit, and gives the bound as the range', () => {
      expect(toGithubActionBenchmark(
        [
          { name: 'KROWN - a', unit: 'ms', value: null, extra: 'Error: [true]', timedOutAfterMs: 120_000 },
          { name: 'KROWN - b', unit: 'ms', value: 60_000, extra: 'Error: [false]' },
        ],
        [
          { name: 'KROWN - a', unit: 'ms', value: 1_000, extra: 'Error: [false]' },
          { name: 'KROWN - b', unit: 'ms', value: null, extra: 'Error: [true]', timedOutAfterMs: 120_000 },
        ],
        references,
        'CPU',
      )).toEqual([
        {
          name: 'KROWN - a vs 3333333',
          unit: 'ratio to reference',
          value: 120,
          range: 'at least, as the current commit timed out',
          extra: 'Current: timed out after 120000 ms, 3333333: 1000 ms\nMachine: CPU',
        },
        {
          name: 'KROWN - b vs 3333333',
          unit: 'ratio to reference',
          value: 0.5,
          range: 'at most, as 3333333 timed out',
          extra: 'Current: 60000 ms, 3333333: timed out after 120000 ms\nMachine: CPU',
        },
        noOmissions,
      ]);
    });

    it('keeps the fastest measurement of an instance that timed out in a later round', () => {
      expect(toGithubActionBenchmark(
        [{ name: 'KROWN - a', unit: 'ms', value: 1_500, extra: 'Error: [false,true]', timedOutAfterMs: 120_000 }],
        [{ name: 'KROWN - a', unit: 'ms', value: 1_000, extra: 'Error: [false,false]' }],
        references,
        'CPU',
      )[0]).toEqual({
        name: 'KROWN - a vs 3333333',
        unit: 'ratio to reference',
        value: 1.5,
        extra: 'Current: 1500 ms, 3333333: 1000 ms\nMachine: CPU',
      });
    });

    it('counts the instances that failed otherwise, or timed out on both commits, and says why', () => {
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
        references,
        'CPU',
      )).toEqual([{
        name: 'Omitted instances vs 3333333',
        unit: 'instances',
        value: 4,
        extra: [
          'KROWN - a failed on the current commit',
          'KROWN - b has no duration on 3333333',
          'KROWN - c has no duration on 3333333',
          'KROWN - d timed out on the current commit and on 3333333',
        ].join('\n'),
      }]);
    });

    it('compares each instance with its own reference commit, and counts the omissions of each', () => {
      expect(toGithubActionBenchmark(
        [
          { name: 'KROWN - a', unit: 'ms', value: 1_500, extra: 'Error: [false]' },
          { name: 'KROWN - b', unit: 'ms', value: 1_000, extra: 'Error: [false]' },
          { name: 'KROWN - c', unit: 'ms', value: null, extra: 'Error: [true]' },
        ],
        [
          { name: 'KROWN - a', unit: 'ms', value: 1_000, extra: 'Error: [false]' },
          { name: 'KROWN - b', unit: 'ms', value: 500, extra: 'Error: [false]' },
          { name: 'KROWN - c', unit: 'ms', value: 1_000, extra: 'Error: [false]' },
        ],
        { '3333333cccc': [ 'KROWN - a' ], '4444444dddd': [ 'KROWN - b', 'KROWN - c' ], '5555555eeee': []},
        'CPU',
      )).toEqual([
        {
          name: 'KROWN - a vs 3333333',
          unit: 'ratio to reference',
          value: 1.5,
          extra: 'Current: 1500 ms, 3333333: 1000 ms\nMachine: CPU',
        },
        {
          name: 'KROWN - b vs 4444444',
          unit: 'ratio to reference',
          value: 2,
          extra: 'Current: 1000 ms, 4444444: 500 ms\nMachine: CPU',
        },
        noOmissions,
        {
          name: 'Omitted instances vs 4444444',
          unit: 'instances',
          value: 1,
          extra: 'KROWN - c failed on the current commit',
        },
        { ...noOmissions, name: 'Omitted instances vs 5555555' },
      ]);
    });

    it('throws for an instance of the current commit without a reference commit', () => {
      expect(() => toGithubActionBenchmark(
        [{ name: 'KROWN - a', unit: 'ms', value: 1_500, extra: 'Error: [false]' }],
        [],
        { '3333333cccc': [ 'KROWN - b' ]},
        'CPU',
      )).toThrow('The instance KROWN - a has no reference commit');
    });

    it('reads the entries of psbr, which list the queries that always failed in a summary rather than entries', () => {
      expect(toGithubActionBenchmark(
        [
          { name: 'GTFS - q2', unit: 'ms', value: 1_000, extra: 'Results: [1,1]; Error: [false,false]' },
          { name: 'GTFS - failed queries', unit: 'failed instantiations', value: 2, extra: 'q1: 2/2 failed' },
        ],
        [
          { name: 'GTFS - q1', unit: 'ms', value: 1_000, extra: 'Results: [1,1]; Error: [false,false]' },
          { name: 'GTFS - q2', unit: 'ms', value: 500, extra: 'Results: [1,1]; Error: [false,false]' },
          { name: 'GTFS - failed queries', unit: 'failed instantiations', value: 0, extra: 'None' },
        ],
        references,
        'CPU',
      )).toEqual([
        {
          name: 'GTFS - q2 vs 3333333',
          unit: 'ratio to reference',
          value: 2,
          extra: 'Current: 1000 ms, 3333333: 500 ms\nMachine: CPU',
        },
        {
          name: 'Omitted instances vs 3333333',
          unit: 'instances',
          value: 1,
          extra: 'GTFS - q1 failed on the current commit',
        },
      ]);
    });
  });
});
