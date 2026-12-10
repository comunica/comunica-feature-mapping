import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BenchmarkInstance } from '../lib/benchmarkRunner';
import { forkMeasurement, runBenchmarks } from '../lib/benchmarkRunner';

// Usage: run-benchmarks <instances.json> <rounds> <results directory> <name>=<repository directory>...
// Writes the results of each repository, a built checkout of this repository, to <results directory>/<name>.json.
const [ instancesFile, rounds, resultsDirectory, ...repositories ] = process.argv.slice(2);

/**
 * The timeout of one materialization, as in the KROWN harness.
 */
const TIMEOUT_MS = 600_000;

const instances = <BenchmarkInstance[]> JSON.parse(readFileSync(instancesFile, 'utf8'));
const repositoryDirectories = Object.fromEntries(repositories
  .map(repository => [ repository.slice(0, repository.indexOf('=')), repository.slice(repository.indexOf('=') + 1) ]));
runBenchmarks(instances, repositoryDirectories, Number(rounds), async(repositoryDirectory, instance) => {
  try {
    const measurement = await forkMeasurement(
      join(__dirname, 'materialize-instance.js'),
      repositoryDirectory,
      instance.mappingFile,
      TIMEOUT_MS,
    );
    process.stderr.write(`${repositoryDirectory} ${instance.name}: ${Math.round(measurement.durationMs)} ms\n`);
    return measurement;
  } catch (error: unknown) {
    process.stderr.write(`${repositoryDirectory} ${instance.name}: ${(<Error> error).message}\n`);
    throw error;
  }
}).then((resultsByRepository) => {
  mkdirSync(resultsDirectory, { recursive: true });
  for (const [ name, results ] of Object.entries(resultsByRepository)) {
    writeFileSync(join(resultsDirectory, `${name}.json`), JSON.stringify(results, null, 2));
  }
}).catch((error: Error) => {
  process.stderr.write(`${error.stack}\n`);
  process.exitCode = 1;
});
