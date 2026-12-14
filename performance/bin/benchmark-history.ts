import { readFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { toGithubActionBenchmark } from '../lib/benchmarkHistory';

// Usage: benchmark-history <head entries> <reference entries> <references>
// Writes the ratios of the head to the reference commit of each instance, as <references> lists them,
// for github-action-benchmark, describing the machine it runs on, which should be the one that measured the entries.
const [ headFile, referenceFile, referencesFile ] = process.argv.slice(2);
const machine = cpus()[0]?.model ?? 'unknown CPU';
process.stdout.write(JSON.stringify(toGithubActionBenchmark(
  JSON.parse(readFileSync(headFile, 'utf8')),
  JSON.parse(readFileSync(referenceFile, 'utf8')),
  JSON.parse(readFileSync(referencesFile, 'utf8')),
  machine,
), null, 2));
