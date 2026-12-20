import { toGithubActionBenchmark, toMaterializedGithubActionBenchmark } from '../lib/benchmarkHistory';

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

  describe('toMaterializedGithubActionBenchmark', () => {
    const materializations = [{ name: 'GTFS', unit: 'ms', value: 15_000, extra: 'Error: [false]' }];

    it('gives the ratios of each query of a suite with a materialization, without and with it', () => {
      expect(toMaterializedGithubActionBenchmark(
        [
          { name: 'GTFS - q1', unit: 'ms', value: 1_000, extra: 'Error: [false]' },
          { name: 'GTFS - q2', unit: 'ms', value: null, extra: 'Error: [true]', timedOutAfterMs: 60_000 },
          { name: 'KROWN - a', unit: 'ms', value: 1, extra: 'Error: [false]' },
        ],
        [
          { name: 'GTFS - q1', unit: 'ms', value: 100, extra: 'Error: [false]' },
          { name: 'GTFS - q2', unit: 'ms', value: 20, extra: 'Error: [false]' },
          // Not run on its virtual source
          { name: 'GTFS - q3', unit: 'ms', value: 10, extra: 'Error: [false]' },
        ],
        materializations,
        'CPU',
      )).toEqual([
        {
          name: 'GTFS - q1 vs materialized',
          unit: 'ratio to reference',
          value: 10,
          extra: 'Current: 1000 ms, materialized: 100 ms\nMachine: CPU',
        },
        {
          name: 'GTFS - q1 vs materialization and materialized',
          unit: 'ratio to reference',
          value: 1_000 / 15_100,
          extra: 'Current: 1000 ms, materialization and materialized: 15100 ms\nMachine: CPU',
        },
        {
          name: 'GTFS - q2 vs materialized',
          unit: 'ratio to reference',
          value: 3_000,
          range: 'at least, as the current commit timed out',
          extra: 'Current: timed out after 60000 ms, materialized: 20 ms\nMachine: CPU',
        },
        {
          name: 'GTFS - q2 vs materialization and materialized',
          unit: 'ratio to reference',
          value: 60_000 / 15_020,
          range: 'at least, as the current commit timed out',
          extra: 'Current: timed out after 60000 ms, materialization and materialized: 15020 ms\nMachine: CPU',
        },
        { name: 'Omitted instances vs materialized', unit: 'instances', value: 0, extra: '' },
      ]);
    });

    it('bounds the ratio with a materialization that timed out', () => {
      expect(toMaterializedGithubActionBenchmark(
        [{ name: 'GTFS - q1', unit: 'ms', value: 1_000, extra: 'Error: [false]' }],
        [{ name: 'GTFS - q1', unit: 'ms', value: 100, extra: 'Error: [false]' }],
        [{ name: 'GTFS', unit: 'ms', value: null, extra: 'Error: [true]', timedOutAfterMs: 120_000 }],
        'CPU',
      )).toContainEqual(expect.objectContaining({
        name: 'GTFS - q1 vs materialization and materialized',
        value: 1_000 / 120_100,
        range: 'at most, as materialization and materialized timed out',
      }));
    });

    it('counts why ratios are missing, once per reason', () => {
      expect(toMaterializedGithubActionBenchmark(
        [
          { name: 'GTFS - q1', unit: 'ms', value: null, extra: 'Error: [true]' },
          { name: 'GTFS - q2', unit: 'ms', value: 1_000, extra: 'Error: [false]' },
          { name: 'GTFS - q3', unit: 'ms', value: null, extra: 'Error: [true]', timedOutAfterMs: 60_000 },
        ],
        [
          { name: 'GTFS - q1', unit: 'ms', value: 100, extra: 'Error: [false]' },
          { name: 'GTFS - q3', unit: 'ms', value: null, extra: 'Error: [true]', timedOutAfterMs: 60_000 },
        ],
        materializations,
        'CPU',
      )).toEqual([{
        name: 'Omitted instances vs materialized',
        unit: 'instances',
        value: 5,
        extra: [
          'GTFS - q1 failed on the current commit',
          'GTFS - q2 has no duration on materialized',
          'GTFS - q2 has no duration on materialization and materialized',
          'GTFS - q3 timed out on the current commit and on materialized',
          'GTFS - q3 timed out on the current commit and on materialization and materialized',
        ].join('\n'),
      }]);
    });
  });
});
