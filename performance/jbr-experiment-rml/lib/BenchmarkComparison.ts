import type { IMappingRuns } from './BenchmarkReports';
import { getLowest, getRunsByName } from './BenchmarkReports';
import type { IRmlResults } from './ExperimentRml';

/**
 * The commits and CI run that a comparison is made for.
 */
export interface IComparisonContext {
  headSha: string;
  baseSha: string;
  runUrl: string;
  // The charts of the benchmarks over the history of the main branch.
  historyUrl: string;
}

function formatRow(cells: string[]): string {
  return `| ${cells.join(' | ')} |`;
}

function formatValue(runs: IMappingRuns | undefined, values: number[] | undefined, unit: string): string {
  const lowest = values && getLowest(values);
  if (lowest !== undefined) {
    return `\`${Math.round(lowest)}\` ${unit}`;
  }
  return runs && runs.failures.length > 0 ? [ ...new Set(runs.failures) ].join(', ') : 'missing';
}

function formatRatio(head: number[] | undefined, base: number[] | undefined): string {
  const headLowest = head && getLowest(head);
  const baseLowest = base && getLowest(base);
  return headLowest !== undefined && baseLowest !== undefined ? `\`${(headLowest / baseLowest).toFixed(2)}\`` : '';
}

/**
 * Render a pull request comment that compares the benchmarks of a pull request with those of its base.
 * @param headResults The results of the runs of the pull request.
 * @param baseResults The results of the runs of the base commit.
 * @param context The compared commits and the CI run that measured them.
 * @return The comment in Markdown.
 */
export function renderBenchmarkComparison(
  headResults: IRmlResults[],
  baseResults: IRmlResults[],
  context: IComparisonContext,
): string {
  const headRuns = getRunsByName(headResults);
  const baseRuns = getRunsByName(baseResults);
  const header = [
    'Benchmark',
    `Time: ${context.headSha}`,
    `Time: ${context.baseSha}`,
    'Time ratio',
    `Peak memory: ${context.headSha}`,
    `Peak memory: ${context.baseSha}`,
    'Memory ratio',
  ];
  const rows = [ ...new Set([ ...headRuns.keys(), ...baseRuns.keys() ]) ].map((name) => {
    const head = headRuns.get(name);
    const base = baseRuns.get(name);
    return formatRow([
      `\`${name}\``,
      formatValue(head, head?.wallMs, 'ms'),
      formatValue(base, base?.wallMs, 'ms'),
      formatRatio(head?.wallMs, base?.wallMs),
      formatValue(head, head?.maxRssMb, 'MB'),
      formatValue(base, base?.maxRssMb, 'MB'),
      formatRatio(head?.maxRssMb, base?.maxRssMb),
    ]);
  });
  return [
    '<!-- performance-comparison -->',
    '',
    '# Benchmark results',
    '',
    'Each mapping is materialized in a fresh Node.js process, alternately for this pull request and its base,',
    'on the same runner. Times are the lowest wall-clock time of a process over all runs,',
    'and memory its lowest peak resident set size.',
    'A ratio below 1 means this pull request is faster or uses less memory.',
    '',
    formatRow(header),
    formatRow(header.map(() => '-')),
    ...rows,
    '',
    `Measured by [this CI run](${context.runUrl}). See [the history on main](${context.historyUrl}).`,
    '',
  ].join('\n');
}
