#!/usr/bin/env node
// Materialize one RML mapping with Comunica materialize-rml and stream the
// result as N-Triples / N-Quads to a file.
// Usage: node run-comunica.js <mapping.ttl> <output file> [mappingDirectory]
// mappingDirectory defaults to the directory of the mapping file.
'use strict';
const fs = require('fs');
const path = require('path');
const ENGINE = process.env.COMUNICA_RML || '/opt/comunica-feature-rml/engines/materialize-rml';
const { RmlEngine } = require(ENGINE);
const { Writer } = require(require.resolve('n3', { paths: [ENGINE] }));

async function main() {
  const [mappingFile, outFile, mappingDirArg] = process.argv.slice(2);
  const mappingDir = path.resolve(mappingDirArg || path.dirname(mappingFile));
  const mapping = fs.readFileSync(mappingFile, 'utf8');
  const out = fs.createWriteStream(outFile);
  const writer = new Writer({ format: 'N-Quads' });
  const quads = await new RmlEngine().materialize(mapping, {
    baseIRI: 'http://ex.com/',
    mappingDirectory: `file://${mappingDir}/`,
    // Only set to measure the cost of removing duplicates; not used for the results in results/runs_*.jsonl
    allowDuplicates: process.env.ALLOW_DUPLICATES === '1',
  });
  let n = 0;
  await new Promise((resolve, reject) => {
    let buf = [];
    const flush = () => { if (buf.length) { const ok = out.write(buf.join('')); buf = []; return ok; } return true; };
    quads.on('data', (q) => {
      buf.push(writer.quadToString(q.subject, q.predicate, q.object, q.graph));
      n++;
      if (buf.length >= 4096 && !flush()) { quads.pause?.(); out.once('drain', () => quads.resume?.()); }
    });
    quads.on('error', reject);
    quads.on('end', () => { flush(); out.end(resolve); });
  });
  process.stderr.write(`quads written: ${n}\n`);
}
main().catch((e) => { process.stderr.write(`ERROR: ${e && e.stack || e}\n`); process.exit(1); });
