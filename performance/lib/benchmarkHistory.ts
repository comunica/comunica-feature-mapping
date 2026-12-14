import type { IGhbenchEntry } from '@comunica/utils-monorepo/lib/performanceComparison';
import { formatTime, getRows } from '@comunica/utils-monorepo/lib/performanceComparison';
import type { BenchmarkEntry } from './benchmarkRunner';
import type { References } from './references';
import { getReferenceByInstance } from './references';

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
 * Convert the entries of the current commit into the ratio of each duration to that on its reference commit,
 * measured on the same machine, for github-action-benchmark.
 * A timeout counts as a duration of the timeout, so the ratio is a bound, which its range says.
 * Instances are those of performance-comparison, which include the queries that psbr leaves out as they always failed.
 * @param headEntries The entries of the current commit.
 * @param referenceEntries The entries of the reference commits, each with the instances that it is the reference of.
 * @param references The instances of each reference commit.
 * @param machine A description of the machine that measured the entries.
 * @return One entry per instance with a ratio, named with its reference commit,
 *   and one per reference commit that counts its instances without a duration or that timed out on both commits,
 *   and says why.
 * @throws Error if an instance of the current commit has no reference commit.
 */
export function toGithubActionBenchmark(
  headEntries: BenchmarkEntry[],
  referenceEntries: BenchmarkEntry[],
  references: References,
  machine: string,
): GithubActionBenchmarkEntry[] {
  const headEntriesByName = new Map(headEntries.map(entry => [ entry.name, entry ]));
  const referenceEntriesByName = new Map(referenceEntries.map(entry => [ entry.name, entry ]));
  const referenceByInstance = getReferenceByInstance(references);
  const omissionsByReference = new Map(Object.keys(references).map(reference => [ reference, <string[]> [] ]));
  const entries: GithubActionBenchmarkEntry[] = [];
  for (const { name } of getRows(headEntries, referenceEntries).filter(row => row.head)) {
    const referenceSha = referenceByInstance.get(name);
    if (!referenceSha) {
      throw new Error(`The instance ${name} has no reference commit`);
    }
    const reference = referenceSha.slice(0, 7);
    const omissions = omissionsByReference.get(referenceSha)!;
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
  for (const [ referenceSha, omissions ] of omissionsByReference) {
    entries.push({
      name: `Omitted instances vs ${referenceSha.slice(0, 7)}`,
      unit: 'instances',
      value: omissions.length,
      extra: omissions.join('\n'),
    });
  }
  return entries;
}
