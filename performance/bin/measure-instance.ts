import { measureInstance } from '../lib/benchmarkRunner';

// Usage, forked by run-benchmarks: measure-instance <repository directory> <instance as JSON>
// Sends the measurement, or the error message, to the parent process.
const [ repositoryDirectory, instance ] = process.argv.slice(2);
// eslint-disable-next-line ts/no-floating-promises
measureInstance(repositoryDirectory, JSON.parse(instance))
  .catch((error: unknown) => {
    const failure = error instanceof Error ? error : new Error(String(error));
    process.stderr.write(`${failure.stack}\n`);
    return { error: failure.message };
  })
  // Exits explicitly, as the engine may keep the event loop alive
  .then(message => process.send!(message, () => process.exit()));
