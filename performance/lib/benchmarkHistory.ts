import type { IGhbenchEntry } from '@comunica/utils-monorepo/lib/performanceComparison';
import { formatTime } from '@comunica/utils-monorepo/lib/performanceComparison';
import type { BenchmarkEntry } from './benchmarkRunner';

/**
 * The duration of an instance: its fastest measurement, or the timeout that its measurement exceeded.
 */
interface InstanceDuration {
  durationMs: number;
  timedOut: boolean;
}

/**
 * The entries for github-action-benchmark, and why the other instances have none.
 */
export interface BenchmarkHistory {
  entries: IGhbenchEntry[];
  omissions: string[];
}

/**
 * Determine the duration of an instance from its entry.
 * @param entry The entry of the instance, if it has one.
 * @return The duration, or undefined if the instance failed without timing out.
 */
function getInstanceDuration(entry: BenchmarkEntry | undefined): InstanceDuration | undefined {
  if (typeof entry?.value === 'number') {
    return { durationMs: entry.value, timedOut: false };
  }
  if (entry?.timedOutAfterMs !== undefined) {
    return { durationMs: entry.timedOutAfterMs, timedOut: true };
  }
}

/**
 * Format the duration of an instance, saying if it timed out.
 * @param duration The duration.
 * @return The formatted duration.
 */
function formatInstanceDuration(duration: InstanceDuration): string {
  const formatted = `${formatTime(duration.durationMs)} ms`;
  return duration.timedOut ? `timed out after ${formatted}` : formatted;
}

/**
 * Convert the entries of the current commit into the ratio of each duration to that on a reference commit,
 * measured on the same machine, for github-action-benchmark.
 * A timeout counts as a duration of the timeout, so the ratio is a bound, and the entry says so.
 * @param headEntries The entries of the current commit.
 * @param referenceEntries The entries of the reference commit.
 * @param referenceSha The reference commit.
 * @param machine A description of the machine that measured the entries.
 * @return One entry per instance with a ratio, named with the reference commit,
 *   and why the instances that failed otherwise, or timed out on both commits, have none.
 */
export function toGithubActionBenchmark(
  headEntries: BenchmarkEntry[],
  referenceEntries: BenchmarkEntry[],
  referenceSha: string,
  machine: string,
): BenchmarkHistory {
  const referenceEntriesByName = new Map(referenceEntries.map(entry => [ entry.name, entry ]));
  const reference = referenceSha.slice(0, 7);
  const history: BenchmarkHistory = { entries: [], omissions: []};
  for (const headEntry of headEntries) {
    const headDuration = getInstanceDuration(headEntry);
    const referenceDuration = getInstanceDuration(referenceEntriesByName.get(headEntry.name));
    if (!headDuration) {
      history.omissions.push(`The instance ${headEntry.name} failed on the current commit`);
    } else if (!referenceDuration) {
      history.omissions.push(`The instance ${headEntry.name} has no duration on ${reference}`);
    } else if (headDuration.timedOut && referenceDuration.timedOut) {
      history.omissions.push(`The instance ${headEntry.name} timed out on the current commit and on ${reference}`);
    } else {
      history.entries.push({
        name: `${headEntry.name} vs ${reference}`,
        unit: 'ratio to reference',
        value: headDuration.durationMs / referenceDuration.durationMs,
        extra: `Current: ${formatInstanceDuration(headDuration)}, ${reference}: ${formatInstanceDuration(referenceDuration)}\nMachine: ${machine}`,
      });
    }
  }
  return history;
}
