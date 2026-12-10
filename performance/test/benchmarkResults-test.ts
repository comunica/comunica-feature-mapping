import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readBenchmarkResults, renderComparisonComment, toGithubActionBenchmark } from '../lib/benchmarkResults';
import type { BenchmarkResult } from '../lib/benchmarkRunner';

const options = {
  headSha: '1111111aaaa',
  baseSha: '2222222bbbb',
  runUrl: 'https://ci/run',
  historyUrl: 'https://ci/history/',
};

describe('benchmarkResults', () => {
  describe('readBenchmarkResults', () => {
    it('reads the results of a file', () => {
      const file = join(mkdtempSync(join(tmpdir(), 'benchmark-results-')), 'head.json');
      const results: BenchmarkResult[] = [{ name: 'a', durationMs: 1, quadCount: 2 }];
      writeFileSync(file, JSON.stringify(results));

      expect(readBenchmarkResults(file)).toEqual(results);
    });
  });

  describe('renderComparisonComment', () => {
    it('marks instances that are significantly slower or faster than on the base commit', () => {
      expect(renderComparisonComment(
        [
          { name: 'same', durationMs: 1_000, quadCount: 10 },
          { name: 'slower', durationMs: 1_100, quadCount: 10 },
          { name: 'faster', durationMs: 900, quadCount: 10 },
        ],
        [
          { name: 'same', durationMs: 1_049, quadCount: 10 },
          { name: 'slower', durationMs: 1_000, quadCount: 10 },
          { name: 'faster', durationMs: 1_000, quadCount: 10 },
        ],
        options,
      )).toBe(`<!-- performance-comparison -->

# KROWN benchmark results

:warning: At least 10% slower than on the base commit: 1 of 3 instances.

| Instance | Quads | Current: 1111111 | Base: 2222222 | Ratio |
|-|-|-|-|-|
| \`same\` | 10 | 1 s | 1.05 s | 0.95 |
| \`slower\` | 10 | 1.1 s | 1 s | 1.10 :warning: |
| \`faster\` | 10 | 0.9 s | 1 s | 0.90 :rocket: |

Measured by [this CI run](https://ci/run). See also the [history on the main branch](https://ci/history/).
`);
    });

    it('reports instances that are not slower, and different quad counts', () => {
      expect(renderComparisonComment(
        [{ name: 'a', durationMs: 1_000, quadCount: 10 }],
        [{ name: 'a', durationMs: 1_000, quadCount: 9 }],
        options,
      )).toContain(`No instance is at least 10% slower than on the base commit.

| Instance | Quads | Current: 1111111 | Base: 2222222 | Ratio |
|-|-|-|-|-|
| \`a\` | 10 :warning: base: 9 | 1 s | 1 s | 1.00 |`);
    });

    it('reports failures and missing results on one table row', () => {
      expect(renderComparisonComment(
        [
          { name: 'failed', error: 'Timed out\nafter | 600 s' },
          { name: 'new', durationMs: 1_000, quadCount: 10 },
        ],
        [
          { name: 'failed', durationMs: 1_000, quadCount: 10 },
          { name: 'removed', error: 'Exited' },
        ],
        options,
      )).toContain(`No instance has a result on the base commit to compare with.

:x: Failed on this pull request: 1 of 2 instances.

| Instance | Quads | Current: 1111111 | Base: 2222222 | Ratio |
|-|-|-|-|-|
| \`failed\` | 10 | :x: Timed out after \\| 600 s | 1 s |  |
| \`new\` | 10 | 1 s | missing |  |
| \`removed\` |  | missing | :x: Exited |  |`);
    });
  });

  describe('toGithubActionBenchmark', () => {
    it('gives the ratio of each duration to that on the reference commit', () => {
      expect(toGithubActionBenchmark(
        [{ name: 'a', durationMs: 1_500, quadCount: 10 }],
        [{ name: 'a', durationMs: 1_000, quadCount: 10 }],
        '3333333cccc',
        'CPU',
      )).toEqual([{
        name: 'a vs 3333333',
        unit: 'ratio to reference',
        value: 1.5,
        extra: 'Current: 1.5 s, 3333333: 1 s\nMachine: CPU',
      }]);
    });

    it('throws on an instance that failed on the current commit', () => {
      expect(() => toGithubActionBenchmark(
        [{ name: 'a', error: 'Timed out' }],
        [{ name: 'a', durationMs: 1_000, quadCount: 10 }],
        '3333333cccc',
        'CPU',
      )).toThrow('The instance a can not be compared with the reference. Current: :x: Timed out, 3333333: 1 s');
    });

    it('throws on an instance without a result on the reference commit', () => {
      expect(() => toGithubActionBenchmark(
        [{ name: 'a', durationMs: 1_000, quadCount: 10 }],
        [],
        '3333333cccc',
        'CPU',
      )).toThrow('The instance a can not be compared with the reference. Current: 1 s, 3333333: missing');
    });
  });
});
