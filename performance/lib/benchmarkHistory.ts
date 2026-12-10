import type { IGhbenchEntry } from '@comunica/utils-monorepo/lib/performanceComparison';
import { formatTime } from '@comunica/utils-monorepo/lib/performanceComparison';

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
  const headValues = new Map(headEntries.map(entry => [ entry.name, entry.value ]));
  const reference = referenceSha.slice(0, 7);
  // Failed instances have no duration, and entries in other units, such as the failures of a suite, no ratio
  const measuredReferenceEntries = referenceEntries
    .filter(entry => entry.unit === 'ms' && typeof entry.value === 'number');
  return measuredReferenceEntries.map(({ name, value }) => {
    const referenceValue = <number> value;
    const headValue = headValues.get(name);
    if (typeof headValue !== 'number') {
      throw new TypeError(`The instance ${name} failed on the current commit, but not on ${reference}`);
    }
    return {
      name: `${name} vs ${reference}`,
      unit: 'ratio to reference',
      value: headValue / referenceValue,
      extra: `Current: ${formatTime(headValue)} ms, ${reference}: ${formatTime(referenceValue)} ms\nMachine: ${machine}`,
    };
  });
}
