import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  GTFS_MADRID_BENCH_DUMP,
  GTFS_MADRID_BENCH_FORMATS,
  GTFS_MADRID_BENCH_GENERATED_FILES,
  GTFS_MADRID_BENCH_HARNESS,
  GTFS_MADRID_BENCH_MATERIALIZATION_INSTANCES,
  getGtfsMadridBenchMaterializationInstances,
  getHarnessQueryPath,
  parseMysqlDump,
  removeBlankLines,
  toRmlCore,
} from '../lib/gtfsMadridBench';

// Usage: generate-gtfs-madrid-bench <output directory>
// Writes the data of GTFS-Madrid-Bench at scale 1 in each format to <output directory>/<format>, as a file per table,
// with its mapping in RML-Core and its queries, as the JBR experiment of GTFS-Madrid-Bench reads them,
// and lists the materialization of each format for run-benchmarks in <output directory>/materialization-instances.json.
const outputDirectory = resolve(process.argv[2]);

async function fetchHarnessFile(path: string): Promise<string> {
  const { repository, commit } = GTFS_MADRID_BENCH_HARNESS;
  const response = await fetch(`${repository.replace('github.com', 'raw.githubusercontent.com')}/${commit}/${path}`);
  if (!response.ok) {
    throw new Error(`Fetching ${path} of GTFS-Madrid-Bench failed with status ${response.status}`);
  }
  return response.text();
}

async function generate(): Promise<void> {
  const formats = Object.entries(GTFS_MADRID_BENCH_FORMATS);
  const harnessPaths = new Set([
    GTFS_MADRID_BENCH_DUMP,
    ...formats.flatMap(([ , { harnessMappingPath, queryNames }]) =>
      [ harnessMappingPath, ...queryNames.map(getHarnessQueryPath) ]),
  ]);
  const harnessFiles: Record<string, string> = Object.fromEntries(await Promise.all([ ...harnessPaths ]
    .map(async path => [ path, await fetchHarnessFile(path) ])));
  const tables = Object.entries(parseMysqlDump(harnessFiles[GTFS_MADRID_BENCH_DUMP]));
  const { mapping, queries } = GTFS_MADRID_BENCH_GENERATED_FILES;
  for (const [ format, { harnessMappingPath, queryNames, serializeTable }] of formats) {
    const formatDirectory = join(outputDirectory, format);
    mkdirSync(join(formatDirectory, queries), { recursive: true });
    for (const [ name, table ] of tables) {
      writeFileSync(join(formatDirectory, `${name}.${format}`), serializeTable(table));
    }
    writeFileSync(join(formatDirectory, mapping), toRmlCore(harnessFiles[harnessMappingPath]));
    for (const name of queryNames) {
      writeFileSync(join(formatDirectory, queries, `${name}.rq`), removeBlankLines(harnessFiles[getHarnessQueryPath(name)]));
    }
  }
  writeFileSync(
    join(outputDirectory, GTFS_MADRID_BENCH_MATERIALIZATION_INSTANCES),
    JSON.stringify(getGtfsMadridBenchMaterializationInstances(outputDirectory), null, 2),
  );
}

generate().catch((error: Error) => {
  process.stderr.write(`${error.stack}\n`);
  process.exitCode = 1;
});
