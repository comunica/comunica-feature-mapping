// Print the operator tree of the plan Comunica materialize-rml builds for a mapping (parse only, no evaluation).
const fs = require('fs'), path = require('path');
const ENGINE = path.resolve(__dirname, '../../../engines/materialize-rml');
const { RmlEngine } = require(ENGINE);
(async () => {
  const [file, depthArg] = process.argv.slice(2);
  const e = new RmlEngine();
  const ctx = e.prepareContext({ baseIRI: 'http://ex.com/', mappingDirectory: `file://${path.dirname(path.resolve(file))}/` });
  const { operation } = await e.actorInitRml.mediatorQueryParse.mediate({ query: fs.readFileSync(file, 'utf8'), queryFormat: { language: 'rml', version: '1.0' }, baseIRI: 'http://ex.com/', context: ctx });
  const maxDepth = +(depthArg || 6);
  const show = (op, d) => {
    if (!op || typeof op !== 'object' || !op.type) return;
    const extra = op.type === 'construct' ? ` (${op.template.length} patterns)` : op.type === 'extend' ? ` ?${op.variable.value}` : op.type === 'join' || op.type === 'union' ? ` (${op.input.length} inputs)` : op.type === 'filter' ? '' : '';
    console.log('  '.repeat(d) + op.type + extra + (op.type==='nop'||op.type.startsWith('rml')? ' ' + JSON.stringify(Object.keys(op)) : ''));
    if (d >= maxDepth) return;
    const kids = Array.isArray(op.input) ? op.input : op.input ? [op.input] : [];
    kids.forEach((k, i) => { if (i < 2 || i === kids.length - 1) show(k, d + 1); else if (i === 2) console.log('  '.repeat(d + 1) + `... ${kids.length - 3} more`); });
  };
  show(operation, 0);
})().catch(e => { console.error(e); process.exit(1); });
