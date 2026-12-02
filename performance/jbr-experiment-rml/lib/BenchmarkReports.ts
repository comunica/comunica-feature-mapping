import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { IRmlResults } from './ExperimentRml';

/**
 * The measured runs of a mapping over several runs of its experiment.
 */
export interface IMappingRuns {
  wallMs: number[];
  maxRssMb: number[];
  // The statuses of the runs that did not succeed, such as `timeout`.
  failures: string[];
}

/**
 * Group the runs in the given results by mapping.
 * @param results The results of runs of the same experiments.
 * @return The runs of each mapping, by its name prefixed with that of its experiment.
 */
export function getRunsByName(results: IRmlResults[]): Map<string, IMappingRuns> {
  const runsByName = new Map<string, IMappingRuns>();
  for (const result of results) {
    for (const instance of result.instances) {
      const name = `${result.experiment} > ${instance.name}`;
      const runs = runsByName.get(name) ?? { wallMs: [], maxRssMb: [], failures: []};
      for (const run of instance.runs) {
        if (run.status === 'ok') {
          runs.wallMs.push(run.wallMs!);
          runs.maxRssMb.push(run.maxRssMb!);
        } else {
          runs.failures.push(run.status);
        }
      }
      runsByName.set(name, runs);
    }
  }
  return runsByName;
}

/**
 * Get the lowest of the measurements of a mapping, which is the least disturbed by other load on the machine.
 * @param values The measurements.
 * @return The lowest, if there are any.
 */
export function getLowest(values: number[]): number | undefined {
  return values.length > 0 ? Math.min(...values) : undefined;
}

/**
 * Read the results of runs of experiments in a directory.
 * @param directory The directory that holds one `results.json` of an experiment per JSON file.
 * @return The results.
 */
export function readResults(directory: string): IRmlResults[] {
  return readdirSync(directory)
    .filter(file => file.endsWith('.json'))
    .map(file => JSON.parse(readFileSync(join(directory, file), 'utf8')));
}
