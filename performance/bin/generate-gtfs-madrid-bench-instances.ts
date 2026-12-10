import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { BenchmarkInstance } from '../lib/benchmarkRunner';
import {
  GTFS_MADRID_BENCH_FILES,
  GTFS_MADRID_BENCH_HARNESS,
  GTFS_MADRID_BENCH_QUERY_NAMES,
  GTFS_MADRID_BENCH_SUITE,
  mysqlDumpToCsv,
  toRmlCore,
} from '../lib/gtfsMadridBench';

// Usage: generate-gtfs-madrid-bench-instances <output directory, which must not exist>
// Writes the data of GTFS-Madrid-Bench at scale 1 as CSV files, with its mapping in RML-Core, and its queries,
// and lists every query over the mapping as an instance in <output directory>/instances.json.
const outputDirectory = resolve(process.argv[2]);
const dataDirectory = join(outputDirectory, 'data');
const queriesDirectory = join(outputDirectory, 'queries');
const mappingFile = join(dataDirectory, 'mapping.rml.ttl');

async function fetchHarnessFile(path: string): Promise<string> {
  const { repository, commit } = GTFS_MADRID_BENCH_HARNESS;
  const response = await fetch(`${repository.replace('github.com', 'raw.githubusercontent.com')}/${commit}/${path}`);
  if (!response.ok) {
    throw new Error(`Fetching ${path} of GTFS-Madrid-Bench failed with status ${response.status}`);
  }
  return response.text();
}

async function generate(): Promise<void> {
  mkdirSync(outputDirectory);
  mkdirSync(dataDirectory);
  mkdirSync(queriesDirectory);
  const csvFiles = mysqlDumpToCsv(await fetchHarnessFile(GTFS_MADRID_BENCH_FILES.dump));
  for (const [ table, csv ] of Object.entries(csvFiles)) {
    writeFileSync(join(dataDirectory, `${table}.csv`), csv);
  }
  writeFileSync(mappingFile, toRmlCore(await fetchHarnessFile(GTFS_MADRID_BENCH_FILES.mapping)));
  const instances: BenchmarkInstance[] = [];
  for (const name of GTFS_MADRID_BENCH_QUERY_NAMES) {
    const queryFile = join(queriesDirectory, `${name}.rq`);
    writeFileSync(queryFile, await fetchHarnessFile(`queries/${name}.rq`));
    instances.push({ name: `${GTFS_MADRID_BENCH_SUITE} - ${name}`, mappingFile, queryFile });
  }
  writeFileSync(join(outputDirectory, 'instances.json'), JSON.stringify(instances, null, 2));
}

generate().catch((error: Error) => {
  process.stderr.write(`${error.stack}\n`);
  process.exitCode = 1;
});
