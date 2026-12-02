#!/usr/bin/env node
import { existsSync } from 'node:fs';
import { renderBenchmarkComparison } from '../lib/BenchmarkComparison';
import { readResults } from '../lib/BenchmarkReports';
import type { IRmlResults } from '../lib/ExperimentRml';

// Usage: rml-benchmark-compare <head results dir> <base results dir> <head sha> <base sha> <run URL> <history URL>
const [ headDirectory, baseDirectory, headSha, baseSha, runUrl, historyUrl ] = process.argv.slice(2);
// A side of which no run succeeded has no directory, which marks its benchmarks as missing.
const readResultsIfAny = (directory: string): IRmlResults[] => existsSync(directory) ? readResults(directory) : [];
process.stdout.write(renderBenchmarkComparison(
  readResultsIfAny(headDirectory),
  readResultsIfAny(baseDirectory),
  { headSha, baseSha, runUrl, historyUrl },
));
