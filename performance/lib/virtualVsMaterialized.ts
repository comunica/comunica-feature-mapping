import { getRows } from '@comunica/utils-monorepo/lib/performanceComparison';
import type { BenchmarkEntry } from './benchmarkRunner';
import type { DurationRatio, InstanceDuration } from './instanceDurations';
import {
  addInstanceDurations,
  divideInstanceDurations,
  formatInstanceDuration,
  getInstanceDurationsByName,
} from './instanceDurations';

/**
 * The sign before a ratio that is a bound.
 */
const RATIO_BOUND_SIGNS: Record<NonNullable<DurationRatio['bound']>, string> = { 'at least': '≥ ', 'at most': '≤ ' };

/**
 * A query with its durations on its virtual source and on a store of its materialization,
 * and the duration of the materialization of its suite.
 */
export interface VirtualVsMaterializedRow {
  name: string;
  virtual: InstanceDuration | undefined;
  materialized: InstanceDuration | undefined;
  materialization: InstanceDuration | undefined;
  materializationAndMaterialized: InstanceDuration | undefined;
  /**
   * If the query ran on its virtual source, so that having no virtual duration means it failed.
   */
  ranVirtual: boolean;
  /**
   * If the query ran on the materialized store, so that having no materialized duration means it failed.
   */
  ranMaterialized: boolean;
}

/**
 * Pair the durations of each query of a suite with a materialization, on its virtual source and on the store.
 * @param virtualEntries The entries of the queries on the virtual sources, of any suite.
 * @param materializedEntries The entries of the queries on the materialized stores.
 * @param materializationEntries The entries of the materializations, named by the suites of their queries.
 * @return A row per query of a suite with a materialization.
 */
export function getVirtualVsMaterializedRows(
  virtualEntries: BenchmarkEntry[],
  materializedEntries: BenchmarkEntry[],
  materializationEntries: BenchmarkEntry[],
): VirtualVsMaterializedRow[] {
  const virtualDurations = getInstanceDurationsByName(virtualEntries);
  const materializedDurations = getInstanceDurationsByName(materializedEntries);
  const materializationDurations = getInstanceDurationsByName(materializationEntries);
  const materializedSuites = new Set(materializationEntries.map(entry => entry.name));
  return getRows(virtualEntries, materializedEntries)
    .filter(row => materializedSuites.has(row.suite))
    .map((row) => {
      const materialized = materializedDurations.get(row.name);
      const materialization = materializationDurations.get(row.suite);
      return {
        name: row.name,
        virtual: virtualDurations.get(row.name),
        materialized,
        materialization,
        materializationAndMaterialized: materialization && materialized &&
          addInstanceDurations(materialization, materialized),
        ranVirtual: row.head !== undefined,
        ranMaterialized: row.base !== undefined,
      };
    });
}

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
 * Format the ratio of two durations in a table with two significant digits, as ratios to a materialization are small,
 * and with ≥ or ≤ if it is a bound.
 * @param numerator The duration to divide, if any.
 * @param denominator The duration to divide by, if any.
 * @return The cell, or n/a without both durations, or if both timed out.
 */
function formatRatioCell(numerator: InstanceDuration | undefined, denominator: InstanceDuration | undefined): string {
  const ratio = numerator && denominator && divideInstanceDurations(numerator, denominator);
  if (!ratio) {
    return 'n/a';
  }
  const sign = ratio.bound ? RATIO_BOUND_SIGNS[ratio.bound] : '';
  return `\`${sign}${Number(ratio.value.toPrecision(2))}\``;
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
  const rows = getVirtualVsMaterializedRows(virtualEntries, materializedEntries, materializationEntries)
    .map(row => `| \`${row.name}\` | ${[
      formatDurationCell(row.virtual, row.ranVirtual),
      formatDurationCell(row.materialized, row.ranMaterialized),
      formatDurationCell(row.materialization, true),
      formatRatioCell(row.virtual, row.materialized),
      formatRatioCell(row.virtual, row.materializationAndMaterialized),
    ].join(' | ')} |`);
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
