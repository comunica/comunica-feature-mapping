import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { QueryEngine } from '../../engines/query-sparql-rml/lib/QueryEngine';
import { GTFS_MADRID_BENCH_QUERY_NAMES } from '../lib/gtfsMadridBench';
import type { NamedPhysicalPlan } from '../lib/queryPlans';
import { QUERY_PLAN_TIMEOUT_MS, explainPhysicalPlan, formatPhysicalPlans } from '../lib/queryPlans';

// Usage: explain-gtfs-madrid-bench <generated directory> <plans file>
// Writes the physical plans of the GTFS-Madrid-Bench queries, which generate-gtfs-madrid-bench wrote to the generated
// directory, with the engine of this checkout, to the plans file.
const [ generatedDirectory, plansFile ] = process.argv.slice(2).map(path => resolve(path));

async function explain(): Promise<void> {
  const engine = new QueryEngine();
  const mappingFile = join(generatedDirectory, 'mapping.rml.ttl');
  const plans: NamedPhysicalPlan[] = [];
  // In sequence, so that the queries do not slow each other down into a timeout
  for (const name of GTFS_MADRID_BENCH_QUERY_NAMES) {
    const query = readFileSync(join(generatedDirectory, 'queries', `${name}.rq`), 'utf8');
    plans.push({ name, query, ...await explainPhysicalPlan(engine, query, mappingFile, QUERY_PLAN_TIMEOUT_MS) });
  }
  writeFileSync(plansFile, formatPhysicalPlans(
    'GTFS-Madrid-Bench query plans',
    'The physical plans of the GTFS-Madrid-Bench queries that CI measures, without measurements. ' +
    'CI checks that they are up to date, so that a diff shows how a change affects them, ' +
    'see the [README](./README.md).',
    plans,
    QUERY_PLAN_TIMEOUT_MS,
  ));
}

explain().then(
  // A source of a stopped query may keep the process alive
  () => process.exit(),
  (error: Error) => {
    process.stderr.write(`${error.stack}\n`);
    process.exit(1);
  },
);
