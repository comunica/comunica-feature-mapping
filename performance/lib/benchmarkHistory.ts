import type { IGhbenchEntry } from '@comunica/utils-monorepo/lib/performanceComparison';
import { formatTime, getRows } from '@comunica/utils-monorepo/lib/performanceComparison';

/**
 * Convert the entries of the current commit into the ratio of each duration to that on a reference commit,
 * measured on the same machine, for github-action-benchmark.
 * @param headEntries The entries of the current commit.
 * @param referenceEntries The entries of the reference commit.
 * @param referenceSha The reference commit.
 * @param machine A description of the machine that measured the entries.
 * @return One entry per instance with a duration on the reference commit, named with the reference commit.
 * @throws Error if an instance has a duration on the reference commit, but not on the current one.
 */
export function toGithubActionBenchmark(
  headEntries: IGhbenchEntry[],
  referenceEntries: IGhbenchEntry[],
  referenceSha: string,
  machine: string,
): IGhbenchEntry[] {
  const reference = referenceSha.slice(0, 7);
  return getRows(headEntries, referenceEntries).flatMap(({ name, head, base }) => {
    const referenceValue = base?.value;
    if (referenceValue === undefined) {
      return [];
    }
    if (head?.value === undefined) {
      throw new Error(`The instance ${name} failed on the current commit, but not on ${reference}`);
    }
    return [{
      name: `${name} vs ${reference}`,
      unit: 'ratio to reference',
      value: head.value / referenceValue,
      extra: `Current: ${formatTime(head.value)} ms, ${reference}: ${formatTime(referenceValue)} ms\nMachine: ${machine}`,
    }];
  });
}
