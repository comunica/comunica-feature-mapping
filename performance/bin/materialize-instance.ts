import { measureMaterialization } from '../lib/benchmarkRunner';

// Usage, forked by run-benchmarks: materialize-instance <repository directory> <mapping file>
// Sends the measurement, or the error message, to the parent process.
const [ repositoryDirectory, mappingFile ] = process.argv.slice(2);
// eslint-disable-next-line ts/no-floating-promises
measureMaterialization(repositoryDirectory, mappingFile)
  .catch((error: unknown) => {
    const failure = error instanceof Error ? error : new Error(String(error));
    process.stderr.write(`${failure.stack}\n`);
    return { error: failure.message };
  })
  // Exits explicitly, as the engine may keep the event loop alive
  .then(message => process.send!(message, () => process.exit()));
