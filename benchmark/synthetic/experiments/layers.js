'use strict';
// node gap.js <variant> <workload> <size> <out>: where the time goes, on pomN-csv
const fs = require('node:fs'), path = require('node:path');
const B = path.join(__dirname, '..'), E = path.join(require('../engines').main.dir, 'engines/materialize-rml');
const [ ,, variant, workload, size, out ] = process.argv;
const dir = path.join(B, 'data', size), csv = path.join(dir, 'people.csv');
const from = (n, ...at) => require(require.resolve(n, { paths: [ E, `${E}/../../packages/actor-resolve-mapping-source-csv`, `${E}/../../node_modules/@comunica/actor-query-operation-distinct-identity`, ...at ]}));
const V = process.env.EXP_SYNC ? "prototype" : process.env.EXP || "main";
const N = Number(/\d+/.exec(workload)[0]);
const COLS = [ 'id', 'age', ...N >= 5 ? [ 'city_id', 'name', 'email', 'country' ] : [], ...N >= 20 ? Array.from({ length: 15 }, (_, i) => `attr${i + 1}`) : [] ];
const X = 'http://example.org/', SAFE = /^[A-Za-z0-9\-._~]*$/u, iri = s => SAFE.test(s) ? s : encodeURIComponent(s);
function sink() {
  const stream = fs.createWriteStream(out); let buf = [], n = 0;
  return { push(s) { buf.push(s); if (++n % 4096 === 0) { stream.write(buf.join('')); buf = []; } }, end: () => new Promise(r => stream.end(buf.join(''), () => r(n))) };
}
function rows() {
  const { parse } = from('csv-parse');
  return fs.createReadStream(csv).pipe(parse({ columns: h => h.map(c => COLS.includes(c) && c), bom: true, skipEmptyLines: true }));
}
const variants = {
  async csvjson() { return require(require.resolve('csvjson', { paths: [ `${B}/node_modules/@comake/rmlmapper-js` ]})).toObject(fs.readFileSync(csv, 'utf8'), { delimiter: ',', quote: '"' }).length; },
  loop: () => loop(false), 'loop-distinct': () => loop(true),
  async main() { return await engine(false); }, async 'main-dup'() { return await engine(true); },
  async comake() { return await comake(true); }, async 'comake-json'() { return await comake(false); },
};
variants['csv-parse'] = () => new Promise((r, j) => { const p = rows(); let k = 0; p.on('data', () => { k++; }); p.on('end', () => r(k)); p.on('error', j); });
async function loop(distinct) {
  const { DataFactory } = from('rdf-data-factory'), { Writer } = from('n3'), { termToUniqueKey } = from('rdf-string'), { BigSet } = from('big-collections');
  const DF = new DataFactory(), w = new Writer({ format: 'N-Quads' }), seen = new BigSet(), s = sink();
  const ns = c => DF.namedNode(`${X}ns#${c}`), TYPE = DF.namedNode('http://www.w3.org/1999/02/22-rdf-syntax-ns#type'), PERSON = ns('Person'), INT = DF.namedNode('http://www.w3.org/2001/XMLSchema#integer');
  const preds = Object.fromEntries([ ...COLS, 'city' ].map(c => [ c, ns(c) ])), rest = COLS.filter(c => ![ 'id', 'age', 'city_id', 'name' ].includes(c));
  const emit = (a, p, o) => { const q = DF.quad(a, p, o); if (distinct) { const k = termToUniqueKey(q); if (seen.has(k)) return; seen.add(k); } s.push(w.quadToString(q.subject, q.predicate, q.object, q.graph)); };
  await new Promise((r, j) => { const p = rows(); p.on('end', r); p.on('error', j); p.on('data', (row) => {
    const a = DF.namedNode(`${X}person/${iri(row.id)}`);
    emit(a, TYPE, PERSON); emit(a, preds.age, DF.literal(row.age, INT));
    if (N >= 5) { emit(a, preds.city, DF.namedNode(`${X}city/${iri(row.city_id)}`)); emit(a, preds.name, DF.literal(row.name, 'en')); for (const c of rest) emit(a, preds[c], DF.literal(row[c])); }
  }); });
  return await s.end();
}
let t0;
async function engine(allowDuplicates) {
  const { RmlEngine } = require(E), { Writer } = from('n3'); t0 = performance.now();
  const w = new Writer({ format: 'N-Quads' }), s = sink();
  const quads = await new RmlEngine().materialize(fs.readFileSync(path.join(dir, `${workload}.ttl`), 'utf8'), { baseIRI: X, mappingDirectory: `file://${dir}/`, allowDuplicates });
  await new Promise((r, j) => { quads.on('data', q => s.push(w.quadToString(q.subject, q.predicate, q.object, q.graph))); quads.on('end', r); quads.on('error', j); });
  return await s.end();
}
async function comake(toRDF) {
  const { parseTurtle } = require(`${B}/node_modules/@comake/rmlmapper-js`); t0 = performance.now();
  const r = await parseTurtle(fs.readFileSync(path.join(dir, `${workload}.legacy.ttl`), 'utf8'), { 'people.csv': fs.readFileSync(csv, 'utf8') }, { toRDF, replace: false, removeNameSpace: false, ignoreValues: [], ignoreEmptyStrings: false, csv: { delimiter: ',' }});
  if (toRDF) fs.writeFileSync(out, r); return r.length;
}
(async () => { t0 = performance.now(); const n = await variants[variant](); console.log(`${workload} ${V} ${variant.padEnd(14)} ${((performance.now() - t0) / 1000).toFixed(2)} s  n=${n}`); process.exit(0); })().catch(e => { console.error(e); process.exit(1); });
