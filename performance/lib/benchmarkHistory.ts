import type { IGhbenchEntry } from '@comunica/utils-monorepo/lib/performanceComparison';
import { formatTime, getRows } from '@comunica/utils-monorepo/lib/performanceComparison';
import type { BenchmarkEntry } from './benchmarkRunner';

/**
 * An entry for github-action-benchmark, whose range its alerts, summaries and charts show next to the value.
 */
export interface GithubActionBenchmarkEntry extends IGhbenchEntry {
  range?: string;
}

/**
 * The duration of an instance: its fastest measurement, or the timeout that its measurement exceeded.
 */
interface InstanceDuration {
  durationMs: number;
  timedOut: boolean;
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
 * Describe the bound that a ratio is when one of its durations timed out.
 * @param headDuration The duration on the current commit.
 * @param referenceDuration The duration on the reference commit.
 * @param reference The abbreviated reference commit.
 * @return The bound, or undefined if neither duration timed out.
 */
function describeRatioBound(
  headDuration: InstanceDuration,
  referenceDuration: InstanceDuration,
  reference: string,
): string | undefined {
  if (headDuration.timedOut) {
    return 'at least, as the current commit timed out';
  }
  if (referenceDuration.timedOut) {
    return `at most, as ${reference} timed out`;
  }
}

/**
 * Convert the entries of the current commit into the ratio of each duration to that on a reference commit,
 * measured on the same machine, for github-action-benchmark.
 * A timeout counts as a duration of the timeout, so the ratio is a bound, which its range says.
 * Instances are those of performance-comparison, which include the queries that psbr leaves out as they always failed.
 * @param headEntries The entries of the current commit.
 * @param referenceEntries The entries of the reference commit.
 * @param referenceSha The reference commit.
 * @param machine A description of the machine that measured the entries.
 * @return One entry per instance with a ratio, named with the reference commit,
 *   and one that counts the instances without a duration or that timed out on both commits, and says why.
 */
export function toGithubActionBenchmark(
  headEntries: BenchmarkEntry[],
  referenceEntries: BenchmarkEntry[],
  referenceSha: string,
  machine: string,
): GithubActionBenchmarkEntry[] {
  const headEntriesByName = new Map(headEntries.map(entry => [ entry.name, entry ]));
  const referenceEntriesByName = new Map(referenceEntries.map(entry => [ entry.name, entry ]));
  const reference = referenceSha.slice(0, 7);
  const entries: GithubActionBenchmarkEntry[] = [];
  const omissions: string[] = [];
  for (const { name } of getRows(headEntries, referenceEntries).filter(row => row.head)) {
    const headDuration = getInstanceDuration(headEntriesByName.get(name));
    const referenceDuration = getInstanceDuration(referenceEntriesByName.get(name));
    if (!headDuration) {
      omissions.push(`${name} failed on the current commit`);
    } else if (!referenceDuration) {
      omissions.push(`${name} has no duration on ${reference}`);
    } else if (headDuration.timedOut && referenceDuration.timedOut) {
      omissions.push(`${name} timed out on the current commit and on ${reference}`);
    } else {
      entries.push({
        name: `${name} vs ${reference}`,
        unit: 'ratio to reference',
        value: headDuration.durationMs / referenceDuration.durationMs,
        range: describeRatioBound(headDuration, referenceDuration, reference),
        extra: `Current: ${formatInstanceDuration(headDuration)}, ${reference}: ${formatInstanceDuration(referenceDuration)}\nMachine: ${machine}`,
      });
    }
  }
  // Also stored without omissions, so an alert fires when instances start failing on a commit without any,
  // and the history is never empty
  entries.push({
    name: `Omitted instances vs ${reference}`,
    unit: 'instances',
    value: omissions.length,
    extra: omissions.join('\n'),
  });
  return entries;
}
