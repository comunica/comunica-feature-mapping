import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BenchmarkInstance } from '../lib/benchmarkRunner';
import { forkMeasurement, runBenchmarks } from '../lib/benchmarkRunner';

// Usage: run-benchmarks <instances.json> <rounds> <results directory> <name>=<repository directory>...
// Writes the entries of each repository, a built checkout of this repository, to <results directory>/<name>.json.
const [ instancesFile, rounds, resultsDirectory, ...repositories ] = process.argv.slice(2);

/**
 * The timeout of one materialization, at which every instance can time out on two commits within the job timeout of CI.
 */
const TIMEOUT_MS = 120_000;

const instances = <BenchmarkInstance[]> JSON.parse(readFileSync(instancesFile, 'utf8'));
const repositoryDirectories = Object.fromEntries(repositories.map((repository) => {
  const separator = repository.indexOf('=');
  return [ repository.slice(0, separator), repository.slice(separator + 1) ];
}));
runBenchmarks(instances, repositoryDirectories, Number(rounds), async(repositoryDirectory, instance) => {
  try {
    const measurement = await forkMeasurement(
      join(__dirname, 'materialize-instance.js'),
      repositoryDirectory,
      instance.mappingFile,
      TIMEOUT_MS,
    );
    process.stderr.write(
      `${repositoryDirectory} ${instance.name}: ${Math.round(measurement.durationMs)} ms, ${measurement.quadCount} quads\n`,
    );
    return measurement;
  } catch (error: unknown) {
    process.stderr.write(`${repositoryDirectory} ${instance.name}: ${(<Error> error).message}\n`);
    throw error;
  }
}).then((entriesByRepository) => {
  mkdirSync(resultsDirectory, { recursive: true });
  for (const [ name, entries ] of Object.entries(entriesByRepository)) {
    writeFileSync(join(resultsDirectory, `${name}.json`), JSON.stringify(entries, null, 2));
  }
}).catch((error: Error) => {
  process.stderr.write(`${error.stack}\n`);
  process.exitCode = 1;
});
