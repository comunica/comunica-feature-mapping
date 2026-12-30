#!/usr/bin/env node
// Measures the effect of a larger young generation of V8 (default: 16 MB per semi-space), and appends to results/semi-space.jsonl.
// node semi-space.js <engine,...> <workload,...> <size:repetitions,...>
'use strict';
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const [ engines, workloads, sizes ] = process.argv.slice(2).map(arg => arg.split(','));
const out = path.join(__dirname, 'out/semi-space.nq');
for (const [ size, reps ] of sizes.map(arg => arg.split(':').map(Number))) {
  for (const workload of workloads) {
    for (let rep = 0; rep < reps; rep++) {
      for (const engine of engines) {
        for (const semiSpaceMB of [ 16, 128 ]) {
          const child = JSON.parse(spawnSync('python3', [ path.join(__dirname, 'measure.py'), '300', 'node', '--max-old-space-size=10000', `--max-semi-space-size=${semiSpaceMB}`, path.join(__dirname, 'runner.js'), engine, workload, String(size), out ], { encoding: 'utf8', maxBuffer: 1e8 }).stdout);
          const ok = !child.timeout && child.code === 0;
          const run = { engine, workload, size, rep, semiSpaceMB, at: new Date().toISOString(), status: child.timeout ? 'timeout' : ok ? 'ok' : 'crash', wallMs: child.wallMs, maxRssKB: child.maxRssKB, ...ok ? JSON.parse(child.stdout.trim().split('\n').pop()) : {}};
          fs.rmSync(out, { force: true });
          fs.appendFileSync(path.join(__dirname, 'results/semi-space.jsonl'), `${JSON.stringify(run)}\n`);
          console.log(size, workload, engine, semiSpaceMB, run.status, (run.wallMs / 1000).toFixed(2), 's', Math.round(run.maxRssKB / 1024), 'MB', run.quads);
        }
      }
    }
  }
}
console.log('SEMI-SPACE DONE');
