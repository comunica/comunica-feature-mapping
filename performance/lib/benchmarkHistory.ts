import type { IGhbenchEntry } from '@comunica/utils-monorepo/lib/performanceComparison';
import { formatTime } from '@comunica/utils-monorepo/lib/performanceComparison';

/**
 * Convert the entries of the current commit into the ratio of each duration to that on a reference commit,
 * measured on the same machine, for github-action-benchmark.
 * @param headEntries The entries of the current commit.
 * @param referenceEntries The entries of the reference commit.
 * @param referenceSha The reference commit.
 * @param machine A description of the machine that measured the entries.
 * @return One entry per instance, named with the reference commit.
 * @throws Error if an instance failed on either commit.
 */
export function toGithubActionBenchmark(
  headEntries: IGhbenchEntry[],
  referenceEntries: IGhbenchEntry[],
  referenceSha: string,
  machine: string,
): IGhbenchEntry[] {
  const referenceValues = new Map(referenceEntries.map(entry => [ entry.name, entry.value ]));
  const reference = referenceSha.slice(0, 7);
  return headEntries.map(({ name, value }) => {
    const referenceValue = referenceValues.get(name);
    if (typeof value !== 'number' || typeof referenceValue !== 'number') {
      throw new TypeError(`The instance ${name} has no duration on the current commit or on ${reference}`);
    }
    return {
      name: `${name} vs ${reference}`,
      unit: 'ratio to reference',
      value: value / referenceValue,
      extra: `Current: ${formatTime(value)} ms, ${reference}: ${formatTime(referenceValue)} ms\nMachine: ${machine}`,
    };
  });
}
