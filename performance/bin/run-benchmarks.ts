import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import type { BenchmarkInstance } from '../lib/benchmarkInstances';
import { forkMeasurement, runBenchmarks } from '../lib/benchmarkRunner';

// Usage: run-benchmarks --instances <instances.json>... --rounds <rounds> --results <results directory>
//   <name>=<repository directory>...
// Writes the entries of each repository, a built checkout of this repository, to <results directory>/<name>.json.
const { values: options, positionals: repositories } = parseArgs({
  options: {
    instances: { type: 'string', multiple: true },
    rounds: { type: 'string' },
    results: { type: 'string' },
  },
  allowPositionals: true,
});
if (!options.instances || !options.rounds || !options.results) {
  throw new Error('run-benchmarks needs --instances, --rounds and --results');
}
const { instances: instancesFiles, results: resultsDirectory } = options;
const rounds = Number(options.rounds);
if (!Number.isInteger(rounds) || rounds < 1) {
  throw new Error(`--rounds must be a positive integer, not ${options.rounds}`);
}

/**
 * The timeout of one measurement, at which every instance can time out on two commits within the job timeout of CI.
 */
const TIMEOUT_MS = 120_000;

const instances = instancesFiles
  .flatMap(instancesFile => <BenchmarkInstance[]> JSON.parse(readFileSync(instancesFile, 'utf8')));
const repositoryDirectories = Object.fromEntries(repositories.map((repository) => {
  const separator = repository.indexOf('=');
  return [ repository.slice(0, separator), repository.slice(separator + 1) ];
}));
runBenchmarks(instances, repositoryDirectories, rounds, async(repositoryDirectory, instance) => {
  try {
    const measurement = await forkMeasurement(
      join(__dirname, 'measure-instance.js'),
      repositoryDirectory,
      instance,
      TIMEOUT_MS,
    );
    process.stderr.write(
      `${repositoryDirectory} ${instance.name}: ${Math.round(measurement.durationMs)} ms, ${measurement.resultCount} results\n`,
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
