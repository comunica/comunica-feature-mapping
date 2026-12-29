#!/usr/bin/env node
// Compares the outputs that bench.js kept (1k and 10k rows) as sets of parsed quads with the draft's -> results/correctness.json
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const ENGINES = require('./engines');
const { expected, WORKLOADS } = require('./workloads');
const { Parser, Writer } = require(require.resolve('n3', { paths: [ path.join(ENGINES.draft.dir, 'engines/materialize-rml') ]}));

const read = (engine, workload, size) => {
  const file = path.join(__dirname, 'out', `${engine}.${workload}.${size}.nq`);
  if (!fs.existsSync(file)) {
    return undefined;
  }
  const writer = new Writer({ format: 'N-Quads' });
  const quads = new Parser({ format: 'N-Quads' }).parse(fs.readFileSync(file, 'utf8'));
  return { raw: quads.length, set: new Set(quads.map(quad => writer.quadToString(quad.subject, quad.predicate, quad.object, quad.graph))) };
};
const results = [];
for (const size of [ 1000, 10000 ]) {
  for (const workload of WORKLOADS) {
    const draft = read('draft', workload, size);
    for (const engine of Object.keys(ENGINES).filter(id => id !== 'previous')) {
      const mine = read(engine, workload, size);
      const result = { size, workload, engine, expected: expected(workload, size) };
      if (mine) {
        Object.assign(result, { status: 'ok', raw: mine.raw, distinct: mine.set.size, countOk: mine.set.size === result.expected });
        if (engine !== 'draft') {
          result.onlyInDraft = [ ...draft.set ].filter(quad => !mine.set.has(quad)).length;
          result.onlyInThis = [ ...mine.set ].filter(quad => !draft.set.has(quad)).length;
          result.identical = result.onlyInDraft === 0 && result.onlyInThis === 0;
        }
      } else {
        result.status = ENGINES[engine].csvOnly && workload.endsWith('json') ? 'unsupported' : 'missing';
      }
      results.push(result);
    }
  }
}
fs.writeFileSync(path.join(__dirname, 'results/correctness.json'), `[\n${results.map(result => JSON.stringify(result)).join(',\n')}\n]\n`);
const bad = results.filter(result => result.status === 'missing' || (result.status === 'ok' && (!result.countOk || result.identical === false)));
console.log(`${results.length} checked, ${bad.length} wrong`, bad);
