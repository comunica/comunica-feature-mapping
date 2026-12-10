import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import type { BenchmarkInstance } from '../lib/benchmarkRunner';
import { forkMeasurement, runBenchmarks } from '../lib/benchmarkRunner';

// Usage: run-benchmarks --instances <instances.json>... [--rounds <rounds, 1>] [--results <directory, results>]
//   <name>=<repository directory>...
// Writes the entries of each repository, a built checkout of this repository, to <results directory>/<name>.json.
const { values: options, positionals: repositories } = parseArgs({
  options: {
    instances: { type: 'string', multiple: true, default: []},
    rounds: { type: 'string', default: '1' },
    results: { type: 'string', default: 'results' },
  },
  allowPositionals: true,
});

/**
 * The timeout of one measurement, at which every instance can time out on two commits within the job timeout of CI.
 */
const TIMEOUT_MS = 120_000;

const instances = options.instances
  .flatMap(instancesFile => <BenchmarkInstance[]> JSON.parse(readFileSync(instancesFile, 'utf8')));
const repositoryDirectories = Object.fromEntries(repositories.map((repository) => {
  const separator = repository.indexOf('=');
  return [ repository.slice(0, separator), repository.slice(separator + 1) ];
}));
runBenchmarks(instances, repositoryDirectories, Number(options.rounds), async(repositoryDirectory, instance) => {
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
  mkdirSync(options.results, { recursive: true });
  for (const [ name, entries ] of Object.entries(entriesByRepository)) {
    writeFileSync(join(options.results, `${name}.json`), JSON.stringify(entries, null, 2));
  }
}).catch((error: Error) => {
  process.stderr.write(`${error.stack}\n`);
  process.exitCode = 1;
});
