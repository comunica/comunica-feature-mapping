import type { IGhbenchEntry } from '@comunica/utils-monorepo/lib/performanceComparison';
import { getRows } from '@comunica/utils-monorepo/lib/performanceComparison';
import type { BenchmarkEntry } from './benchmarkRunner';
import type { InstanceDuration } from './instanceDurations';
import { divideInstanceDurations, formatInstanceDuration, getInstanceDurationsByName } from './instanceDurations';
import type { References } from './references';
import { getReferenceByInstance } from './references';
import { getVirtualVsMaterializedRows } from './virtualVsMaterialized';

/**
 * An entry for github-action-benchmark, whose range its alerts, summaries and charts show next to the value.
 */
export interface GithubActionBenchmarkEntry extends IGhbenchEntry {
  range?: string;
}

/**
 * Give the ratio of the duration of an instance on the current commit to a reference duration on the same machine.
 * A timeout counts as a duration of the timeout, so the ratio is a bound, which its range says.
 * @param name The instance.
 * @param reference What the reference duration is of, which names the entry.
 * @param headDuration The duration on the current commit, if it has one.
 * @param referenceDuration The reference duration, if there is one.
 * @param machine A description of the machine that measured both.
 * @return The entry, or why the instance has none.
 */
function toRatioEntry(
  name: string,
  reference: string,
  headDuration: InstanceDuration | undefined,
  referenceDuration: InstanceDuration | undefined,
  machine: string,
): GithubActionBenchmarkEntry | string {
  if (!headDuration) {
    return `${name} failed on the current commit`;
  }
  if (!referenceDuration) {
    return `${name} has no duration on ${reference}`;
  }
  const ratio = divideInstanceDurations(headDuration, referenceDuration);
  if (!ratio) {
    return `${name} timed out on the current commit and on ${reference}`;
  }
  return {
    name: `${name} vs ${reference}`,
    unit: 'ratio to reference',
    value: ratio.value,
    range: ratio.bound && `${ratio.bound}, as ${ratio.bound === 'at least' ? 'the current commit' : reference} timed out`,
    extra: `Current: ${formatInstanceDuration(headDuration)}, ${reference}: ${formatInstanceDuration(referenceDuration)}\nMachine: ${machine}`,
  };
}

/**
 * Count the instances without a ratio to a reference, and say why.
 * It is also stored without any, so that the history is never empty.
 * @param reference What the reference durations are of.
 * @param omissions Why each omitted instance has no ratio.
 * @return The entry.
 */
function toOmissionsEntry(reference: string, omissions: string[]): GithubActionBenchmarkEntry {
  return { name: `Omitted instances vs ${reference}`, unit: 'instances', value: omissions.length, extra: omissions.join('\n') };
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
  const headDurations = getInstanceDurationsByName(headEntries);
  const referenceDurations = getInstanceDurationsByName(referenceEntries);
  const referenceByInstance = getReferenceByInstance(references);
  const omissionsByReference = new Map(Object.keys(references).map(reference => [ reference, <string[]> [] ]));
  const entries: GithubActionBenchmarkEntry[] = [];
  for (const { name } of getRows(headEntries, referenceEntries).filter(row => row.head)) {
    const referenceSha = referenceByInstance.get(name);
    if (!referenceSha) {
      throw new Error(`The instance ${name} has no reference commit`);
    }
    const reference = referenceSha.slice(0, 7);
    const entry = toRatioEntry(name, reference, headDurations.get(name), referenceDurations.get(name), machine);
    if (typeof entry === 'string') {
      omissionsByReference.get(referenceSha)!.push(entry);
    } else {
      entries.push(entry);
    }
  }
  // An alert fires when instances start failing on a commit without any
  for (const [ referenceSha, omissions ] of omissionsByReference) {
    entries.push(toOmissionsEntry(referenceSha.slice(0, 7), omissions));
  }
  return entries;
}

/**
 * Convert the durations of the queries of the current commit into their ratios to those on the materialized stores,
 * without and with the materialization, measured on the same machine, for github-action-benchmark.
 * @param virtualEntries The entries of the queries on the virtual sources, of any suite.
 * @param materializedEntries The entries of the queries on the materialized stores.
 * @param materializationEntries The entries of the materializations, named by the suites of their queries.
 * @param machine A description of the machine that measured the entries.
 * @return Per query of a suite with a materialization that the current commit ran, an entry per ratio that it has,
 *   and one that counts why ratios are missing, once per reason.
 */
export function toMaterializedGithubActionBenchmark(
  virtualEntries: BenchmarkEntry[],
  materializedEntries: BenchmarkEntry[],
  materializationEntries: BenchmarkEntry[],
  machine: string,
): GithubActionBenchmarkEntry[] {
  const ratioEntries = getVirtualVsMaterializedRows(virtualEntries, materializedEntries, materializationEntries)
    .filter(row => row.ranVirtual)
    .flatMap(({ name, virtual, materialized, materializationAndMaterialized }) => [
      toRatioEntry(name, 'materialized', virtual, materialized, machine),
      toRatioEntry(name, 'materialization and materialized', virtual, materializationAndMaterialized, machine),
    ]);
  const omissions = ratioEntries.filter((entry): entry is string => typeof entry === 'string');
  return [
    ...ratioEntries.filter((entry): entry is GithubActionBenchmarkEntry => typeof entry !== 'string'),
    // Both ratios of a query that failed on the current commit lack them for the same reason
    toOmissionsEntry('materialized', [ ...new Set(omissions) ]),
  ];
}
