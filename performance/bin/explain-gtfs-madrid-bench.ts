import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { QueryEngine } from '../../engines/query-sparql-rml/lib/QueryEngine';
import { GTFS_MADRID_BENCH_GENERATED_FILES, GTFS_MADRID_BENCH_QUERY_NAMES } from '../lib/gtfsMadridBench';
import type { NamedPhysicalPlan } from '../lib/queryPlans';
import { explainPhysicalPlan, formatPhysicalPlans } from '../lib/queryPlans';

// Usage: explain-gtfs-madrid-bench <generated directory> <plans file>
// Writes the physical plans of the GTFS-Madrid-Bench queries, which generate-gtfs-madrid-bench wrote to the generated
// directory, with the engine of this checkout, to the plans file.
const [ generatedDirectory, plansFile ] = process.argv.slice(2).map(path => resolve(path));
// Only caps a query that does not finish, as its operations start well before
const timeoutMs = 10_000;

async function explain(): Promise<void> {
  const engine = new QueryEngine();
  const { mapping, queries } = GTFS_MADRID_BENCH_GENERATED_FILES;
  const mappingFile = join(generatedDirectory, mapping);
  const plans: NamedPhysicalPlan[] = [];
  // In sequence, so that the queries do not slow each other down into a timeout
  for (const name of GTFS_MADRID_BENCH_QUERY_NAMES) {
    const query = readFileSync(join(generatedDirectory, queries, `${name}.rq`), 'utf8');
    plans.push({ name, query, ...await explainPhysicalPlan(engine, query, mappingFile, timeoutMs) });
  }
  writeFileSync(plansFile, `# GTFS-Madrid-Bench query plans

The physical plans of the GTFS-Madrid-Bench queries that CI measures, without measurements, see the [README](./README.md).

${formatPhysicalPlans(plans)}
`);
}

explain().catch((error: Error) => {
  process.stderr.write(`${error.stack}\n`);
  process.exitCode = 1;
});
