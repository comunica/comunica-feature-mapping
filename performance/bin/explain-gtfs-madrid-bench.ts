import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { QueryEngine } from '../../engines/query-sparql-rml/lib/QueryEngine';
import { GTFS_MADRID_BENCH_GENERATED_FILES, GTFS_MADRID_BENCH_QUERY_NAMES } from '../lib/gtfsMadridBench';
import { explainOptimizedPlan, explainPhysicalPlan } from '../lib/queryPlans';

// Usage: explain-gtfs-madrid-bench <generated directory> <plans directory>
// Replaces the plans directory by the plans of the GTFS-Madrid-Bench queries, which generate-gtfs-madrid-bench wrote to
// the generated directory, with the engine of this checkout: per query, the query, its optimized plan, and its physical
// plan.
const [ generatedDirectory, plansDirectory ] = process.argv.slice(2).map(path => resolve(path));
// Only caps a query that does not finish, as its operations start well before. It is the timeout of the benchmark, so
// that a query that finishes there finishes here too, on any runner.
const timeoutMs = 60_000;

async function explain(): Promise<void> {
  const engine = new QueryEngine();
  const { mapping, queries } = GTFS_MADRID_BENCH_GENERATED_FILES;
  const mappingFile = join(generatedDirectory, mapping);
  rmSync(plansDirectory, { recursive: true, force: true });
  mkdirSync(plansDirectory, { recursive: true });
  // In sequence, so that the queries do not slow each other down into a timeout
  for (const name of GTFS_MADRID_BENCH_QUERY_NAMES) {
    const query = readFileSync(join(generatedDirectory, queries, `${name}.rq`), 'utf8');
    const planFile = join(plansDirectory, name);
    writeFileSync(`${planFile}.rq`, `${query}\n`);
    writeFileSync(`${planFile}.sparql`, `${await explainOptimizedPlan(engine, query, mappingFile)}\n`);
    writeFileSync(`${planFile}.physical.txt`, `${await explainPhysicalPlan(engine, query, mappingFile, timeoutMs)}\n`);
  }
}

explain().catch((error: Error) => {
  process.stderr.write(`${error.stack}\n`);
  process.exitCode = 1;
});
