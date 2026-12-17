import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  GTFS_MADRID_BENCH_DUMP,
  GTFS_MADRID_BENCH_FORMATS,
  GTFS_MADRID_BENCH_GENERATED_FILES,
  GTFS_MADRID_BENCH_HARNESS,
  getHarnessQueryPath,
  parseMysqlDump,
  removeBlankLines,
  toRmlCore,
} from '../lib/gtfsMadridBench';

// Usage: generate-gtfs-madrid-bench <output directory>
// Writes the data of GTFS-Madrid-Bench at scale 1 in each format to <output directory>/<format>, as a file per table,
// with its mapping in RML-Core, and its queries to <output directory>/<format>/queries,
// as the JBR experiment of GTFS-Madrid-Bench reads them.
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
  const tables = Object.entries(parseMysqlDump(await fetchHarnessFile(GTFS_MADRID_BENCH_DUMP)));
  const { mapping: mappingFile, queries: queriesDirectory } = GTFS_MADRID_BENCH_GENERATED_FILES;
  for (const [ format, { mapping, queryNames, serializeTable }] of Object.entries(GTFS_MADRID_BENCH_FORMATS)) {
    const formatDirectory = join(outputDirectory, format);
    mkdirSync(join(formatDirectory, queriesDirectory), { recursive: true });
    for (const [ name, table ] of tables) {
      writeFileSync(join(formatDirectory, `${name}.${format}`), serializeTable(name, table));
    }
    writeFileSync(join(formatDirectory, mappingFile), toRmlCore(await fetchHarnessFile(mapping)));
    for (const name of queryNames) {
      writeFileSync(
        join(formatDirectory, queriesDirectory, `${name}.rq`),
        removeBlankLines(await fetchHarnessFile(getHarnessQueryPath(name))),
      );
    }
  }
}

generate().catch((error: Error) => {
  process.stderr.write(`${error.stack}\n`);
  process.exitCode = 1;
});
