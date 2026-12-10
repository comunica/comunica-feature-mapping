import { readFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { toGithubActionBenchmark } from '../lib/benchmarkHistory';

// Usage: benchmark-history <head entries> <reference entries> <reference sha>
// Writes the ratios of the head to the reference for github-action-benchmark,
// describing the machine it runs on, which should be the one that measured the entries,
// and a GitHub Actions warning per instance without a ratio.
const [ headFile, referenceFile, referenceSha ] = process.argv.slice(2);
const machine = cpus()[0]?.model ?? 'unknown CPU';
const { entries, omissions } = toGithubActionBenchmark(
  JSON.parse(readFileSync(headFile, 'utf8')),
  JSON.parse(readFileSync(referenceFile, 'utf8')),
  referenceSha,
  machine,
);
for (const omission of omissions) {
  process.stderr.write(`::warning::${omission}\n`);
}
process.stdout.write(JSON.stringify(entries, null, 2));
