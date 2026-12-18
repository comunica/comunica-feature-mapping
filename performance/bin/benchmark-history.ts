import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { toGithubActionBenchmark, toMaterializedGithubActionBenchmark } from '../lib/benchmarkHistory';

// Usage: benchmark-history <head entries> <reference entries> <references> <materialized entries>
//   <materialization entries> <output directory>
// Writes, for github-action-benchmark, the ratios of the head to the reference commit of each instance,
// as <references> lists them, to <output directory>/benchmark-history.json, and the ratios of each query on its
// virtual source to the materialized store, without and with the materialization,
// to <output directory>/materialized-history.json.
// Both describe the machine they are converted on, which should be the one that measured the entries.
const [ headFile, referenceFile, referencesFile, materializedFile, materializationFile, outputDirectory ] =
  process.argv.slice(2);
const readJson = (file: string): any => JSON.parse(readFileSync(file, 'utf8'));
const machine = cpus()[0]?.model ?? 'unknown CPU';
const headEntries = readJson(headFile);
mkdirSync(outputDirectory, { recursive: true });
writeFileSync(join(outputDirectory, 'benchmark-history.json'), JSON.stringify(toGithubActionBenchmark(
  headEntries,
  readJson(referenceFile),
  readJson(referencesFile),
  machine,
), null, 2));
writeFileSync(join(outputDirectory, 'materialized-history.json'), JSON.stringify(toMaterializedGithubActionBenchmark(
  headEntries,
  readJson(materializedFile),
  readJson(materializationFile),
  machine,
), null, 2));
