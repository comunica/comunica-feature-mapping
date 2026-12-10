import { readFileSync } from 'node:fs';
import type { BenchmarkResult, Measurement } from './benchmarkRunner';

/**
 * An entry of the `customSmallerIsBetter` format of github-action-benchmark.
 */
export interface GithubActionBenchmarkEntry {
  name: string;
  unit: string;
  value: number;
  extra: string;
}

/**
 * The commits and links that a comparison comment refers to.
 */
export interface ComparisonOptions {
  headSha: string;
  baseSha: string;
  runUrl: string;
  historyUrl: string;
}

/**
 * Ratio of the durations from which an instance is marked as slower or faster than on the base commit.
 */
const SIGNIFICANT_RATIO = 1.1;

/**
 * Read the results that run-benchmarks wrote for one repository.
 * @param file The JSON file of the results.
 * @return The results.
 */
export function readBenchmarkResults(file: string): BenchmarkResult[] {
  return JSON.parse(readFileSync(file, 'utf8'));
}

/**
 * Render a markdown comment that compares the results of a pull request with those of its base commit.
 * @param headResults The results of the pull request.
 * @param baseResults The results of the base commit.
 * @param options The commits and links to refer to.
 * @return The comment, starting with a marker by which it can be found and updated.
 */
export function renderComparisonComment(
  headResults: BenchmarkResult[],
  baseResults: BenchmarkResult[],
  options: ComparisonOptions,
): string {
  const headByName = indexByName(headResults);
  const baseByName = indexByName(baseResults);
  const names = [ ...new Set([ ...headByName.keys(), ...baseByName.keys() ]) ];
  let comparedCount = 0;
  let slowerCount = 0;
  const rows = names.map((name) => {
    const head = headByName.get(name);
    const base = baseByName.get(name);
    let ratio = '';
    let quads = formatQuadCount(head) || formatQuadCount(base);
    if (isMeasurement(head) && isMeasurement(base)) {
      comparedCount++;
      // Rounded as shown, so a ratio shown as the threshold is marked as well
      const headToBaseRatio = Number((head.durationMs / base.durationMs).toFixed(2));
      ratio = headToBaseRatio.toFixed(2);
      if (headToBaseRatio >= SIGNIFICANT_RATIO) {
        slowerCount++;
        ratio += ' :warning:';
      } else if (headToBaseRatio <= 1 / SIGNIFICANT_RATIO) {
        ratio += ' :rocket:';
      }
      if (head.quadCount !== base.quadCount) {
        quads += ` :warning: base: ${base.quadCount}`;
      }
    }
    return `| \`${name}\` | ${quads} | ${formatResult(head)} | ${formatResult(base)} | ${ratio} |`;
  });
  const failedCount = headResults.filter(result => !isMeasurement(result)).length;
  const significantPercentage = `${Math.round((SIGNIFICANT_RATIO - 1) * 100)}%`;
  const summary = [ `No instance is at least ${significantPercentage} slower than on the base commit.` ];
  if (comparedCount === 0) {
    summary[0] = 'No instance has a result on the base commit to compare with.';
  } else if (slowerCount > 0) {
    summary[0] = `:warning: At least ${significantPercentage} slower than on the base commit: ${slowerCount} of ${comparedCount} instances.`;
  }
  if (failedCount > 0) {
    summary.push(`:x: Failed on this pull request: ${failedCount} of ${headResults.length} instances.`);
  }
  return [
    '<!-- performance-comparison -->',
    '',
    '# KROWN benchmark results',
    '',
    ...summary.flatMap(line => [ line, '' ]),
    `| Instance | Quads | Current: ${options.headSha.slice(0, 7)} | Base: ${options.baseSha.slice(0, 7)} | Ratio |`,
    '|-|-|-|-|-|',
    ...rows,
    '',
    `Measured by [this CI run](${options.runUrl}). See also the [history on the main branch](${options.historyUrl}).`,
    '',
  ].join('\n');
}

/**
 * Convert results to the `customSmallerIsBetter` format of github-action-benchmark,
 * as the ratio of each instance's duration to that on a reference commit, measured on the same machine.
 * @param headResults The results of the current commit.
 * @param referenceResults The results of the reference commit.
 * @param referenceSha The reference commit.
 * @param machine A description of the machine that measured the results.
 * @return One entry per instance, named with the reference commit.
 * @throws Error if an instance failed on either commit.
 */
export function toGithubActionBenchmark(
  headResults: BenchmarkResult[],
  referenceResults: BenchmarkResult[],
  referenceSha: string,
  machine: string,
): GithubActionBenchmarkEntry[] {
  const referenceByName = indexByName(referenceResults);
  const reference = referenceSha.slice(0, 7);
  return headResults.map((head) => {
    const referenceResult = referenceByName.get(head.name);
    const durations = `Current: ${formatResult(head)}, ${reference}: ${formatResult(referenceResult)}`;
    if (!isMeasurement(head) || !isMeasurement(referenceResult)) {
      throw new Error(`The instance ${head.name} can not be compared with the reference. ${durations}`);
    }
    return {
      name: `${head.name} vs ${reference}`,
      unit: 'ratio to reference',
      value: head.durationMs / referenceResult.durationMs,
      extra: `${durations}\nMachine: ${machine}`,
    };
  });
}

/**
 * Index results by the name of their instance.
 * @param results The results, with unique names.
 * @return Each result keyed by its name.
 */
function indexByName(results: BenchmarkResult[]): Map<string, BenchmarkResult> {
  return new Map(results.map(result => [ result.name, result ]));
}

function isMeasurement(result: BenchmarkResult | undefined): result is BenchmarkResult & Measurement {
  return result !== undefined && 'durationMs' in result;
}

function formatQuadCount(result: BenchmarkResult | undefined): string {
  return isMeasurement(result) ? String(result.quadCount) : '';
}

function formatResult(result: BenchmarkResult | undefined): string {
  if (result === undefined) {
    return 'missing';
  }
  if (isMeasurement(result)) {
    return `${Number((result.durationMs / 1_000).toPrecision(3))} s`;
  }
  // Kept on one table row
  return `:x: ${result.error.replaceAll(/\s+/gu, ' ').replaceAll('|', String.raw`\|`)}`;
}
