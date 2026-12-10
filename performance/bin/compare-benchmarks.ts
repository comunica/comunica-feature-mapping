import { readBenchmarkResults, renderComparisonComment } from '../lib/benchmarkResults';

// Usage: compare-benchmarks <head results> <base results> <head sha> <base sha> <CI run URL> <history URL>
// Writes a markdown comment that compares the results of a pull request with those of its base commit.
const [ headFile, baseFile, headSha, baseSha, runUrl, historyUrl ] = process.argv.slice(2);
process.stdout.write(renderComparisonComment(
  readBenchmarkResults(headFile),
  readBenchmarkResults(baseFile),
  { headSha, baseSha, runUrl, historyUrl },
));
