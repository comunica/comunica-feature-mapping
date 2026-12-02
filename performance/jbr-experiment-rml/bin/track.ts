#!/usr/bin/env node
import { createBenchmarkHistoryEntries } from '../lib/BenchmarkHistory';
import { readResults } from '../lib/BenchmarkReports';

// Usage: rml-benchmark-track <results dir>
const [ directory ] = process.argv.slice(2);
process.stdout.write(JSON.stringify(createBenchmarkHistoryEntries(readResults(directory)), null, 2));
