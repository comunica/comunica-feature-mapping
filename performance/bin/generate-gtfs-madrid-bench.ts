import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  GTFS_MADRID_BENCH_FILES,
  GTFS_MADRID_BENCH_GENERATED_FILES,
  GTFS_MADRID_BENCH_HARNESS,
  GTFS_MADRID_BENCH_QUERY_NAMES,
  mysqlDumpToCsv,
  removeBlankLines,
  toRmlCore,
} from '../lib/gtfsMadridBench';

// Usage: generate-gtfs-madrid-bench <output directory>
// Writes the data of GTFS-Madrid-Bench at scale 1 as CSV files, with its mapping in RML-Core, to the output directory,
// and its queries to <output directory>/queries, as the JBR experiment of GTFS-Madrid-Bench reads them.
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
  const [ dump, mapping, ...queries ] = await Promise.all([
    GTFS_MADRID_BENCH_FILES.dump,
    GTFS_MADRID_BENCH_FILES.mapping,
    ...GTFS_MADRID_BENCH_QUERY_NAMES.map(name => `${GTFS_MADRID_BENCH_FILES.queries}/${name}.rq`),
  ].map(fetchHarnessFile));
  const { mapping: mappingFile, queries: queriesDirectory } = GTFS_MADRID_BENCH_GENERATED_FILES;
  mkdirSync(join(outputDirectory, queriesDirectory), { recursive: true });
  for (const [ table, csv ] of Object.entries(mysqlDumpToCsv(dump))) {
    writeFileSync(join(outputDirectory, `${table}.csv`), csv);
  }
  writeFileSync(join(outputDirectory, mappingFile), toRmlCore(mapping));
  for (const [ index, name ] of GTFS_MADRID_BENCH_QUERY_NAMES.entries()) {
    writeFileSync(join(outputDirectory, queriesDirectory, `${name}.rq`), removeBlankLines(queries[index]));
  }
}

generate().catch((error: Error) => {
  process.stderr.write(`${error.stack}\n`);
  process.exitCode = 1;
});
