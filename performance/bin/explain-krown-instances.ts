import { readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { RmlEngine } from '../../engines/materialize-rml/lib/RmlEngine';
import type { BenchmarkInstance } from '../lib/benchmarkRunner';
import { KROWN_SUITE } from '../lib/krownInstances';
import { explainOptimizedConstructs, writePlanFiles } from '../lib/queryPlans';

// Usage: explain-krown-instances <instances file> <plans directory>
// Replaces the plans directory by the plans of the KROWN instances that generate-krown-instances listed in the
// instances file, with the engine of this checkout: per instance, named without the suite, its mapping and its
// optimized constructs.
const [ instancesFile, plansDirectory ] = process.argv.slice(2).map(path => resolve(path));

async function explain(): Promise<void> {
  const engine = new RmlEngine();
  const instances = <BenchmarkInstance[]> JSON.parse(readFileSync(instancesFile, 'utf8'));
  rmSync(plansDirectory, { recursive: true, force: true });
  for (const { name, mappingFile } of instances) {
    writePlanFiles(join(plansDirectory, name.replace(`${KROWN_SUITE} - `, '')), {
      '.rml.ttl': readFileSync(mappingFile, 'utf8'),
      '.sparql': await explainOptimizedConstructs(engine, mappingFile),
    });
  }
}

explain().catch((error: Error) => {
  process.stderr.write(`${error.stack}\n`);
  process.exitCode = 1;
});
