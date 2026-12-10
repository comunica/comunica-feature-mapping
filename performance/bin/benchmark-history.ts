import { cpus } from 'node:os';
import { readBenchmarkResults, toGithubActionBenchmark } from '../lib/benchmarkResults';

// Usage: benchmark-history <head results> <reference results> <reference sha>
// Writes the results for the history in the format of github-action-benchmark.
// Run on the machine that measured the results, which it describes in the history.
const [ headFile, referenceFile, referenceSha ] = process.argv.slice(2);
const machine = cpus()[0]?.model ?? 'unknown CPU';
process.stdout.write(JSON.stringify(
  toGithubActionBenchmark(readBenchmarkResults(headFile), readBenchmarkResults(referenceFile), referenceSha, machine),
  null,
  2,
));
