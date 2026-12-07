#!/usr/bin/env node
/* eslint-disable import/no-nodejs-modules, no-sync */
// Runs the JSONPath Compliance Test Suite, https://github.com/jsonpath-standard/jsonpath-compliance-test-suite
// Usage: node spec/jsonpath-compliance-test-suite.js <commit of the test suite> [regex of test case names to skip]
const fs = require('node:fs');
const path = require('node:path');
const { isDeepStrictEqual } = require('node:util');
const { ActorResolveMappingSourceJsonPath } = require('..');

/**
 * Get the test suite at a commit, fetching it if it is not cached.
 * @param {string} commit The commit of the test suite.
 * @return {Promise<{ name: string }[]>} The test cases.
 */
async function getTestCases(commit) {
  // The cache is kept between CI runs
  const cachedFile = path.join(__dirname, '../../../.rdf-test-suite-cache', `jsonpath-cts-${commit}.json`);
  if (!fs.existsSync(cachedFile)) {
    const url = `https://raw.githubusercontent.com/jsonpath-standard/jsonpath-compliance-test-suite/${commit}/cts.json`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Could not fetch ${url}: HTTP status ${response.status}`);
    }
    fs.mkdirSync(path.dirname(cachedFile), { recursive: true });
    fs.writeFileSync(cachedFile, await response.text());
  }
  return JSON.parse(fs.readFileSync(cachedFile, 'utf8')).tests;
}

/**
 * Run a single test case.
 * @param {{ selector: string, document: unknown, invalid_selector?: boolean, result?: unknown[],
 *   results?: unknown[][] }} testCase The test case.
 * @return {string | undefined} Why the test case failed, or undefined if it passed.
 */
function runTestCase(testCase) {
  let selected;
  try {
    selected = ActorResolveMappingSourceJsonPath.createEvaluator(testCase.selector, 'iterator')(testCase.document);
  } catch (error) {
    return testCase.invalid_selector ? undefined : `unexpected error: ${error.message}`;
  }
  if (testCase.invalid_selector) {
    return `expected an error, but selected ${JSON.stringify(selected)}`;
  }
  // The order of the members of an object is not defined, so some test cases allow several results
  const results = testCase.results ?? [ testCase.result ];
  return results.some(result => isDeepStrictEqual(selected, result)) ?
    undefined :
    `selected ${JSON.stringify(selected)} instead of ${JSON.stringify(results[0])}`;
}

(async() => {
  const [ commit, skip ] = process.argv.slice(2);
  if (!commit) {
    throw new Error('Usage: jsonpath-compliance-test-suite.js <commit of the test suite> [regex of test cases to skip]');
  }
  const skipPattern = skip ? new RegExp(skip, 'u') : undefined;
  const testCases = (await getTestCases(commit)).filter(({ name }) => !skipPattern?.test(name));
  const failures = [];
  for (const testCase of testCases) {
    const failure = runTestCase(testCase);
    if (failure) {
      failures.push(testCase.name);
      process.stdout.write(`✖ ${testCase.name} (${testCase.selector}): ${failure}\n`);
    }
  }
  process.stdout.write(`${testCases.length - failures.length} / ${testCases.length} JSONPath test cases passed\n`);
  process.exitCode = failures.length > 0 ? 1 : 0;
})();
