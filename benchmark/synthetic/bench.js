#!/usr/bin/env node
// Measures engines alternately, one process at a time, and appends to results/runs.jsonl. Finished runs are skipped.
// node bench.js <engine,...> <size:repetitions,...> [workload,...]
'use strict';
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ENGINES = require('./engines');
const { expected, WORKLOADS } = require('./workloads');
const [ engines, sizes, only ] = process.argv.slice(2).map(arg => arg.split(','));
const TIMEOUT_S = 300;
const LEDGER = path.join(__dirname, 'results/runs.jsonl');
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(path.dirname(LEDGER), { recursive: true });

const runs = fs.existsSync(LEDGER) ? fs.readFileSync(LEDGER, 'utf8').trim().split('\n').filter(Boolean).map(line => JSON.parse(line)) : [];
const cpu = os.cpus()[0].model;
for (const [ size, reps ] of sizes.map(arg => arg.split(':').map(Number))) {
  for (const workload of only ?? WORKLOADS) {
    for (let rep = 0; rep < reps; rep++) {
      for (const engine of engines) {
        const mine = runs.filter(run => run.engine === engine && run.workload === workload);
        // An engine that failed on a workload is not run on it again, also not at larger sizes
        if (mine.some(run => run.size === size && run.rep === rep) || mine.some(run => run.status !== 'ok' && run.size <= size)) {
          continue;
        }
        const run = { engine, workload, size, rep, at: new Date().toISOString(), cpu, node: process.version };
        if (ENGINES[engine].csvOnly && workload.endsWith('json')) {
          Object.assign(run, { status: 'unsupported', error: 'CSV input only' });
        } else {
          const out = path.join(OUT, `${engine}.${workload}.nq`);
          fs.rmSync(out, { force: true });
          const start = process.hrtime.bigint();
          const child = spawnSync('node', [ '--max-old-space-size=10000', path.join(__dirname, 'runner.js'), engine, workload, String(size), out ], { encoding: 'utf8', timeout: TIMEOUT_S * 1000, killSignal: 'SIGKILL', maxBuffer: 1e8 });
          run.wallMs = Number(process.hrtime.bigint() - start) / 1e6;
          if (child.error?.code === 'ETIMEDOUT') {
            Object.assign(run, { status: 'timeout', error: `killed after ${TIMEOUT_S}s` });
          } else if (child.status === 0) {
            Object.assign(run, JSON.parse(child.stdout.trim().split('\n').pop()));
            run.status = run.quads === expected(workload, size) ? 'ok' : 'count differs';
          } else {
            Object.assign(run, { status: 'crash', error: child.stderr.split('\n').filter(line => /error/iu.test(line)).slice(0, 2).join(' | ').slice(0, 300) || `exit ${child.status} ${child.signal}` });
          }
          // Keep small outputs for check.js
          if (size > 10000) {
            fs.rmSync(out, { force: true });
          } else if (fs.existsSync(out)) {
            fs.renameSync(out, path.join(OUT, `${engine}.${workload}.${size}.nq`));
          }
        }
        runs.push(run);
        fs.appendFileSync(LEDGER, `${JSON.stringify(run)}\n`);
        console.log(`${size} ${workload} ${engine} ${rep}: ${run.status} ${((run.wallMs ?? 0) / 1000).toFixed(2)} s ${Math.round((run.maxRssKB ?? 0) / 1024)} MB ${run.quads ?? ''} ${run.error ?? ''}`);
      }
    }
  }
}
console.log('BENCH DONE');
