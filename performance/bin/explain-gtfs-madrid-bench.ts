import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { QueryEngine } from '../../engines/query-sparql-rml/lib/QueryEngine';
import { GTFS_MADRID_BENCH_FORMATS, GTFS_MADRID_BENCH_GENERATED_FILES } from '../lib/gtfsMadridBench';
import { explainOptimizedPlan, explainPhysicalPlan, replacePlanFiles } from '../lib/queryPlans';

// Usage: explain-gtfs-madrid-bench <generated directory> <plans directory>
// Replaces the plans directory by the plans of the GTFS-Madrid-Bench queries of each format, which
// generate-gtfs-madrid-bench wrote to the generated directory, with the engine of this checkout: per format and query,
// in <plans directory>/<format>, the query, its optimized plan, and its physical plan.
const [ generatedDirectory, plansDirectory ] = process.argv.slice(2).map(path => resolve(path));
// Only caps a query that does not finish, as its operations start well before. It is the timeout of the benchmark, so
// that a query that finishes there finishes here too, on any runner.
const timeoutMs = 60_000;

async function explain(): Promise<void> {
  const engine = new QueryEngine();
  const { mapping, queries } = GTFS_MADRID_BENCH_GENERATED_FILES;
  const plans: Record<string, Record<string, string>> = {};
  for (const [ format, { queryNames }] of Object.entries(GTFS_MADRID_BENCH_FORMATS)) {
    const mappingFile = join(generatedDirectory, format, mapping);
    // In sequence, so that the queries do not slow each other down into a timeout
    for (const name of queryNames) {
      const query = readFileSync(join(generatedDirectory, format, queries, `${name}.rq`), 'utf8');
      plans[join(format, name)] = {
        '.rq': query,
        '.sparql': await explainOptimizedPlan(engine, query, mappingFile),
        '.physical.txt': await explainPhysicalPlan(engine, query, mappingFile, timeoutMs),
      };
    }
  }
  replacePlanFiles(plansDirectory, plans);
}

explain().catch((error: Error) => {
  process.stderr.write(`${error.stack}\n`);
  process.exitCode = 1;
});
