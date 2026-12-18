import { getRows } from '@comunica/utils-monorepo/lib/performanceComparison';
import type { BenchmarkEntry } from './benchmarkRunner';
import type { InstanceDuration } from './instanceDurations';
import { addInstanceDurations, formatInstanceDuration, getInstanceDurationsByName } from './instanceDurations';

/**
 * Format a duration in a table, or say why it has none.
 * @param duration The duration, if any.
 * @param measured If it was measured, so that having none means it failed.
 * @return The cell.
 */
function formatDurationCell(duration: InstanceDuration | undefined, measured: boolean): string {
  if (duration) {
    return formatInstanceDuration(duration);
  }
  return measured ? 'failed' : 'n/a';
}

/**
 * Format the ratio of two durations in a table with two significant digits, as ratios to a materialization are small.
 * A timeout counts as a duration of the timeout, so the ratio is a bound, which ≥ or ≤ says.
 * @param numerator The duration to divide, if any.
 * @param denominator The duration to divide by, if any.
 * @return The cell, or n/a without both durations, or if both timed out.
 */
function formatRatioCell(numerator: InstanceDuration | undefined, denominator: InstanceDuration | undefined): string {
  if (!numerator || !denominator || (numerator.timedOut && denominator.timedOut)) {
    return 'n/a';
  }
  let sign = '';
  if (numerator.timedOut) {
    sign = '≥ ';
  } else if (denominator.timedOut) {
    sign = '≤ ';
  }
  return `\`${sign}${Number((numerator.durationMs / denominator.durationMs).toPrecision(2))}\``;
}

/**
 * Render a table that compares each query on its virtual source with the same query on a store of its materialization,
 * by the ratio of their durations, without and with the duration of the materialization.
 * @param virtualEntries The entries of the queries on the virtual sources, of any suite.
 * @param materializedEntries The entries of the queries on the materialized stores.
 * @param materializationEntries The entries of the materializations, named by the suites of their queries.
 * @return The table in Markdown, under a heading, with a row per query of a suite with a materialization.
 */
export function renderVirtualVsMaterializedComparison(
  virtualEntries: BenchmarkEntry[],
  materializedEntries: BenchmarkEntry[],
  materializationEntries: BenchmarkEntry[],
): string {
  const virtualDurations = getInstanceDurationsByName(virtualEntries);
  const materializedDurations = getInstanceDurationsByName(materializedEntries);
  const materializationDurations = getInstanceDurationsByName(materializationEntries);
  const materializedSuites = new Set(materializationEntries.map(entry => entry.name));
  const rows = getRows(virtualEntries, materializedEntries)
    .filter(row => materializedSuites.has(row.suite))
    .map((row) => {
      const virtual = virtualDurations.get(row.name);
      const materialized = materializedDurations.get(row.name);
      const materialization = materializationDurations.get(row.suite);
      const materializationAndMaterialized = materialization && materialized &&
        addInstanceDurations(materialization, materialized);
      return `| \`${row.name}\` | ${[
        formatDurationCell(virtual, row.head !== undefined),
        formatDurationCell(materialized, row.base !== undefined),
        formatDurationCell(materialization, true),
        formatRatioCell(virtual, materialized),
        formatRatioCell(virtual, materializationAndMaterialized),
      ].join(' | ')} |`;
    });
  return [
    '\n\n# Virtual vs. materialized\n',
    'Each query on its virtual source, against the same query on an ordered store',
    'that the current commit loads with its materialization in bulk.',
    'The ratios divide the virtual duration by the materialized one, without and with the materialization,',
    'so below 1, the virtual source is faster.',
    'A timeout counts as a duration of the timeout, so its ratio is a bound.\n',
    '| Query | Virtual | Materialized | Materialization | Ratio | Ratio with materialization |',
    '|-|-|-|-|-|-|',
    ...rows,
    '',
  ].join('\n');
}
