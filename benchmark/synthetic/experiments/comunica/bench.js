// COMUNICA=<built checkout of next/minor> node bench.js <rounds>: BIND and failing expressions over an in-memory store of 2 x 200k triples, median ms per query
const R = require('node:path').resolve(process.env.COMUNICA) + '/'; const from = n => require(require.resolve(n, { paths: [ R + 'engines/query-sparql', R ]}));
const { QueryEngine } = require(R + 'engines/query-sparql'); const { RdfStore } = from('rdf-stores'); const { DataFactory } = from('rdf-data-factory'); const { createHash } = require('node:crypto');
const DF = new DataFactory(), N = 200000, ex = n => DF.namedNode(`http://ex.org/${n}`), INT = DF.namedNode('http://www.w3.org/2001/XMLSchema#integer');
const store = RdfStore.createDefault(); for (let i = 0; i < N; i++) { store.addQuad(DF.quad(ex(`s${i}`), ex('int'), DF.literal(String(i), INT))); store.addQuad(DF.quad(ex(`s${i}`), ex('str'), DF.literal(`x${i}`))); }
const queries = {
  'no expression': '?s ex:int ?o',
  'BIND(?o + 1)': '?s ex:int ?o BIND(?o + 1 AS ?d)',
  'BIND(CONCAT)': '?s ex:str ?o BIND(CONCAT(?o, "-x") AS ?d)',
  'BIND(STRLEN)': '?s ex:str ?o BIND(STRLEN(?o) AS ?d)',
  'BIND fails: string + 1': '?s ex:str ?o BIND(?o + 1 AS ?d)',
  'BIND(COALESCE(unbound, 0))': '?s ex:int ?o BIND(COALESCE(?x, 0) AS ?d)',
  'FILTER(?o + 1 > 5)': '?s ex:int ?o FILTER(?o + 1 > 5)',
  'FILTER fails: string + 1 > 5': '?s ex:str ?o FILTER(?o + 1 > 5)',
};
(async () => { const engine = new QueryEngine(), out = {}, rounds = Number(process.argv[2]);
  for (const [ name, q ] of Object.entries(queries)) { const t = []; let n, h;
    for (let i = 0; i < rounds + 2; i++) { const s = performance.now(); const stream = await engine.queryBindings(`PREFIX ex: <http://ex.org/> SELECT * { ${q} }`, { sources: [ store ]}); n = 0; h = 0; await new Promise((r, j) => { stream.on('data', b => { n++; if (i === 0) h += (b.get('d')?.value ?? '-').length; }); stream.on('end', r); stream.on('error', j); }); if (i > 1) t.push(performance.now() - s); if (i === 0) out[name] = h; }
    t.sort((a, b) => a - b); console.log(JSON.stringify({ name, ms: Math.round(t[t.length >> 1]), n, check: out[name] })); } process.exit(0); })();
