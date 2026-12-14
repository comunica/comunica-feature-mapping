import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { addTimedOutQueries } from '../lib/gtfsMadridBench';

// Usage: add-timed-out-queries <psbr entries> <experiment output directory> <experiment label>
// Writes the entries of psbr with one per query whose executions all timed out, which psbr omits.
const [ entriesFile, outputDirectory, label ] = process.argv.slice(2);
process.stdout.write(JSON.stringify(addTimedOutQueries(
  JSON.parse(readFileSync(entriesFile, 'utf8')),
  JSON.parse(readFileSync(join(outputDirectory, 'query-results-raw.json'), 'utf8')),
  label,
), null, 2));
