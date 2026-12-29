// The RML engines other than Comunica, each called as its documentation shows. All get their sources as strings.
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const JAR = path.join(__dirname, 'vendor/rmlmapper-8.1.0-r380-all.jar');
const OPTIONS = { toRDF: true, replace: false, removeNameSpace: false, ignoreValues: [], ignoreEmptyStrings: false, csv: { delimiter: ',' }};

const engines = {
  rocketrml() {
    const { parseFileLive } = require('rocketrml');
    return (mapping, sources) => parseFileLive(mapping, sources, OPTIONS);
  },
  comake() {
    const { parseTurtle } = require('@comake/rmlmapper-js');
    return (mapping, sources) => parseTurtle(mapping, sources, OPTIONS);
  },
  flexrml() {
    const { mapData } = require('flexrml-node');
    // It names a source by sd:name instead of by a file
    return (mapping, sources) => mapData(
      Object.fromEntries(Object.entries(sources).map(([ name, text ]) => [ name.split('.')[0], text ])),
      `@prefix sd: <https://w3id.org/okn/o/sd#> .\n${mapping.replaceAll(/rml:source "(\w+)\.csv"/gu, 'rml:source [ a sd:DatasetSpecification ; sd:name "$1" ]')}`,
    );
  },
  rmlmapper() {
    const RMLMapperWrapper = require('@rmlio/rmlmapper-java-wrapper');
    process.env.JAVA_TOOL_OPTIONS = `${process.env.JAVA_TOOL_OPTIONS ?? ''} -Xmx10g`;
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rmlmapper-'));
    return async (mapping, sources) => {
      try {
        return (await new RMLMapperWrapper(JAR, tmp, true).execute(mapping, { sources, serialization: 'nquads' })).output;
      } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    };
  },
};

module.exports.run = async(id, { dir, workload, format, out }) => {
  const map = engines[id]();
  const start = performance.now();
  const mapping = fs.readFileSync(path.join(dir, `${workload}.legacy.ttl`), 'utf8');
  const tables = workload.startsWith('join') ? [ 'people', 'cities' ] : [ 'people' ];
  const sources = Object.fromEntries(tables.map(table => [ `${table}.${format}`, fs.readFileSync(path.join(dir, `${table}.${format}`), 'utf8') ]));
  const text = await map(mapping, sources);
  fs.writeFileSync(out, text);
  let count = 0;
  for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) {
    count++;
  }
  return { start, count: count + (text.length > 0 && !text.endsWith('\n') ? 1 : 0) };
};
