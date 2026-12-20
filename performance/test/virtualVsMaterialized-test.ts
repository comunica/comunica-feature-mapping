import { renderVirtualVsMaterializedComparison } from '../lib/virtualVsMaterialized';

describe('virtualVsMaterialized', () => {
  describe('renderVirtualVsMaterializedComparison', () => {
    it('gives the ratios of each query of a suite with a materialization, without and with it', () => {
      expect(renderVirtualVsMaterializedComparison(
        [
          { name: 'GTFS - q1', unit: 'ms', value: 1_000, extra: 'Error: [false]' },
          { name: 'GTFS - q2', unit: 'ms', value: null, extra: 'Error: [true]', timedOutAfterMs: 60_000 },
          { name: 'GTFS - q3', unit: 'ms', value: 30, extra: 'Error: [false]' },
          { name: 'GTFS - q4', unit: 'ms', value: null, extra: 'Error: [true]' },
          { name: 'KROWN - a', unit: 'ms', value: 1, extra: 'Error: [false]' },
        ],
        [
          { name: 'GTFS - q1', unit: 'ms', value: 100, extra: 'Error: [false]' },
          { name: 'GTFS - q2', unit: 'ms', value: 20, extra: 'Error: [false]' },
          { name: 'GTFS - q3', unit: 'ms', value: null, extra: 'Error: [true]' },
          { name: 'GTFS - q4', unit: 'ms', value: 10, extra: 'Error: [false]' },
        ],
        [{ name: 'GTFS', unit: 'ms', value: 15_000, extra: 'Error: [false]' }],
      )).toBe(`

# Virtual vs. materialized

Each query on its virtual source, against the same query on an ordered store
that the current commit loads with its materialization in bulk.
The ratios divide the virtual duration by the materialized one, without and with the materialization,
so below 1, the virtual source is faster.
A timeout counts as a duration of the timeout, so its ratio is a bound.

| Query | Virtual | Materialized | Materialization | Ratio | Ratio with materialization |
|-|-|-|-|-|-|
| \`GTFS - q1\` | 1000 ms | 100 ms | 15000 ms | \`10\` | \`0.066\` |
| \`GTFS - q2\` | timed out after 60000 ms | 20 ms | 15000 ms | \`≥ 3000\` | \`≥ 4\` |
| \`GTFS - q3\` | 30 ms | failed | 15000 ms | n/a | n/a |
| \`GTFS - q4\` | failed | 10 ms | 15000 ms | n/a | n/a |
`);
    });

    it('bounds the ratios by a materialization that timed out, and says which queries were not measured', () => {
      expect(renderVirtualVsMaterializedComparison(
        [
          { name: 'GTFS - q1', unit: 'ms', value: 1_000, extra: 'Error: [false]' },
          { name: 'GTFS - q2', unit: 'ms', value: null, extra: 'Error: [true]', timedOutAfterMs: 60_000 },
        ],
        [{ name: 'GTFS - q1', unit: 'ms', value: 100, extra: 'Error: [false]' }],
        [{ name: 'GTFS', unit: 'ms', value: null, extra: 'Error: [true]', timedOutAfterMs: 120_000 }],
      )).toContain(`
| \`GTFS - q1\` | 1000 ms | 100 ms | timed out after 120000 ms | \`10\` | \`≤ 0.0083\` |
| \`GTFS - q2\` | timed out after 60000 ms | n/a | timed out after 120000 ms | n/a | n/a |
`);
    });

    it('says that a materialization failed', () => {
      expect(renderVirtualVsMaterializedComparison(
        [{ name: 'GTFS - q1', unit: 'ms', value: 1_000, extra: 'Error: [false]' }],
        [],
        [{ name: 'GTFS', unit: 'ms', value: null, extra: 'Error: [true]' }],
      )).toContain('| `GTFS - q1` | 1000 ms | n/a | failed | n/a | n/a |');
    });
  });
});
