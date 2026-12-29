#!/usr/bin/env node
// One measurement in one process: node --max-old-space-size=10000 runner.js <engine> <workload> <size> <out.nq>
// Prints one JSON line: mapMs is the time after loading the modules until the output is written.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ENGINES = require('./engines');
const [ ,, id, workload, size, out ] = process.argv;
const dir = path.join(__dirname, 'data', size);
const format = workload.split('-')[1];
const engine = ENGINES[id];

async function comunica() {
  const engineDir = path.join(engine.dir, 'engines/materialize-rml');
  const { RmlEngine } = require(engineDir);
  const { Writer } = require(require.resolve('n3', { paths: [ engineDir ]}));
  const start = performance.now();
  const stream = fs.createWriteStream(out);
  const writer = new Writer({ format: 'N-Quads' });
  const quads = await new RmlEngine().materialize(fs.readFileSync(path.join(dir, `${workload}.ttl`), 'utf8'), {
    baseIRI: 'http://example.org/',
    mappingDirectory: `${pathToFileURL(dir).href}/`,
  });
  let count = 0;
  await new Promise((resolve, reject) => {
    let buffer = [];
    quads.on('data', (quad) => {
      count++;
      buffer.push(writer.quadToString(quad.subject, quad.predicate, quad.object, quad.graph));
      if (buffer.length >= 4096) {
        const ok = stream.write(buffer.join(''));
        buffer = [];
        if (!ok) {
          quads.pause?.();
          stream.once('drain', () => quads.resume?.());
        }
      }
    });
    quads.on('error', reject);
    quads.on('end', () => {
      stream.end(buffer.join(''), resolve);
    });
  });
  return { start, count };
}

async function main() {
  const { start, count } = engine.kind === 'comunica' ?
    await comunica() :
    await require('./others').run(id, { dir, workload, format, out });
  console.log(JSON.stringify({ quads: count, mapMs: performance.now() - start, maxRssKB: process.resourceUsage().maxRSS }));
}

main().then(() => process.exit(0), (error) => {
  console.error(`ERROR ${error?.name}: ${error?.message}`);
  process.exit(1);
});
