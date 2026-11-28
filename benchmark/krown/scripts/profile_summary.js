// Self time per function (top N) and inclusive time of selected functions from a V8 .cpuprofile
const fs = require('fs');
const p = JSON.parse(fs.readFileSync(process.argv[2]));
const dt = {}; const n = p.samples.length;
const total = (p.endTime - p.startTime) / 1e3;
const byId = new Map(p.nodes.map(x => [x.id, x]));
const parent = new Map(); for (const x of p.nodes) for (const c of x.children || []) parent.set(c, x.id);
const count = new Map(); for (const s of p.samples) count.set(s, (count.get(s) || 0) + 1);
const self = {}; const incl = {};
const key = x => `${x.callFrame.functionName || '(anon)'} ${x.callFrame.url.replace(/.*node_modules\//, '').replace(/.*comunica-feature-rml\//, '')}:${x.callFrame.lineNumber + 1}`;
for (const [id, c] of count) {
  const x = byId.get(id); const k = key(x); self[k] = (self[k] || 0) + c;
  const seen = new Set(); let cur = id;
  while (cur !== undefined) { const kk = key(byId.get(cur)); if (!seen.has(kk)) { incl[kk] = (incl[kk] || 0) + c; seen.add(kk); } cur = parent.get(cur); }
}
const pct = c => (100 * c / n).toFixed(1) + '%';
console.log(`profile ${total.toFixed(1)} ms, ${n} samples`);
console.log('--- top self'); Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 18).forEach(([k, c]) => console.log(pct(c).padStart(6), k));
const pat = new RegExp(process.argv[3] || 'Identity|quadToString|termToString|parse|Csv|csv|write|quadToStringQuad|construct|bind|extend');
console.log('--- inclusive (matching)'); Object.entries(incl).filter(([k]) => pat.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 18).forEach(([k, c]) => console.log(pct(c).padStart(6), k));
