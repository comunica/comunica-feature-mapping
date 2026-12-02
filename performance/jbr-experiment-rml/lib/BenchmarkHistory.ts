import { getLowest, getRunsByName } from './BenchmarkReports';
import type { IRmlResults } from './ExperimentRml';

/**
 * A result in the customSmallerIsBetter format of github-action-benchmark, which charts each name over the commits.
 */
export interface IBenchmarkHistoryEntry {
  name: string;
  unit: string;
  value: number;
}

/**
 * Convert benchmark results into results for the history of the main branch.
 * Each mapping yields its lowest time and its lowest peak memory over the runs.
 * Mappings without a successful run yield nothing, which leaves a gap in their charts.
 * @param results The results of runs of the same experiments.
 * @return The results for github-action-benchmark.
 */
export function createBenchmarkHistoryEntries(results: IRmlResults[]): IBenchmarkHistoryEntry[] {
  return [ ...getRunsByName(results) ].flatMap(([ name, runs ]) => {
    const wallMs = getLowest(runs.wallMs);
    const maxRssMb = getLowest(runs.maxRssMb);
    return wallMs === undefined || maxRssMb === undefined ?
        [] :
        [
          { name, unit: 'ms', value: Math.round(wallMs) },
          { name: `${name} (peak memory)`, unit: 'MB', value: Math.round(maxRssMb) },
        ];
  });
}
