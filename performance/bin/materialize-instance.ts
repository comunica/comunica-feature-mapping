import type { BenchmarkInstance } from '../lib/benchmarkRunner';
import { measureMaterialization } from '../lib/benchmarkRunner';
import { createMaterializedRmlStore } from '../lib/materializedRmlSources';

// Usage, forked by run-benchmarks: materialize-instance <repository directory> <instance as JSON>
// Sends the measurement, or the error message, to the parent process.
const [ repositoryDirectory, instance ] = process.argv.slice(2);
const { mappingFile, loadIntoOrderedStore } = <BenchmarkInstance> JSON.parse(instance);
const store = loadIntoOrderedStore ? createMaterializedRmlStore() : undefined;
// eslint-disable-next-line ts/no-floating-promises
measureMaterialization(repositoryDirectory, mappingFile, store)
  .catch((error: unknown) => {
    const failure = error instanceof Error ? error : new Error(String(error));
    process.stderr.write(`${failure.stack}\n`);
    return { error: failure.message };
  })
  // Exits explicitly, as the engine may keep the event loop alive
  .then(message => process.send!(message, () => process.exit()));
