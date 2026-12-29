#!/usr/bin/env node
// Writes the inputs and the mappings of every workload: node gen.js 1000 10000 100000 1000000
// data/<size>/ holds people.{csv,json}, cities.{csv,json}, and per workload <workload>.ttl (RML-Core, for Comunica)
// and <workload>.legacy.ttl (rr: / rml: / ql:, for the other engines). The data is seeded, so each run gives the same.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const ATTRS = Array.from({ length: 15 }, (_, i) => `attr${i + 1}`);
const PEOPLE = [ 'id', 'name', 'age', 'email', 'country', 'city_id', ...ATTRS ];
const CITIES = [ 'id', 'name' ];
const FIRST = [ 'Anna', 'Bram', 'Chloe', 'Daan', 'Emma', 'Finn', 'Greet', 'Hugo', 'Ines', 'Jan', 'Kaat', 'Lars', 'Mila', 'Noor', 'Otto', 'Paul' ];
const LAST = [ 'Peeters', 'Janssens', 'Maes', 'Jacobs', 'Mertens', 'Willems', 'Claes', 'Goossens', 'Wouters', 'De Smet', 'Dubois', 'Lambert' ];
const COUNTRY = [ 'BE', 'NL', 'FR', 'DE', 'LU', 'ES', 'IT', 'PT' ];

// mulberry32
function random(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function writeTable(file, columns, count, rowOf, key) {
  const csv = fs.openSync(`${file}.csv`, 'w');
  const json = fs.openSync(`${file}.json`, 'w');
  fs.writeSync(csv, `${columns.join(',')}\n`);
  fs.writeSync(json, `{"${key}":[\n`);
  let c = [];
  let j = [];
  for (let i = 1; i <= count; i++) {
    const row = rowOf(i);
    c.push(columns.map(column => row[column]).join(','));
    j.push(JSON.stringify(row) + (i === count ? '' : ','));
    if (c.length === 10000 || i === count) {
      fs.writeSync(csv, `${c.join('\n')}\n`);
      fs.writeSync(json, `${j.join('\n')}\n`);
      c = [];
      j = [];
    }
  }
  fs.writeSync(json, ']}\n');
  fs.closeSync(csv);
  fs.closeSync(json);
}

// ---- mappings
const literal = (name, extra) => ({ predicate: name, reference: name, extra });
const POMS = [
  { predicate: 'age', reference: 'age', datatype: 'integer' },
  { predicate: 'city', template: 'http://example.org/city/{city_id}' },
  { predicate: 'name', reference: 'name', language: 'en' },
  literal('email'),
  literal('country'),
  ...ATTRS.map(name => literal(name)),
];
const WORKLOADS = {
  pom1: { people: POMS.slice(0, 1) },
  pom5: { people: POMS.slice(0, 5) },
  pom20: { people: POMS },
  join: { people: [ literal('name'), { predicate: 'livesIn', join: true } ], cities: [ literal('name') ] },
};

/** The two vocabularies differ in namespaces, in how a source is described, and in how a JSON member is referenced. */
function mapping(workload, format, size, legacy) {
  const json = format === 'json';
  // RML-Core needs an RFC 9535 query as reference and in a template, the legacy engines the name of the member
  const ref = name => json && !legacy ? `$.${name}` : name;
  const template = value => value.replaceAll(/\{(\w+)\}/gu, (_, name) => `{${ref(name)}}`);
  const term = legacy ? 'rr' : 'rml';
  const source = (table) => {
    const iterator = json ? ` ; rml:iterator "$.${table}[*]"` : '';
    return legacy ?
      `rml:logicalSource [ rml:source "${table}.${format}" ; rml:referenceFormulation ql:${json ? 'JSONPath' : 'CSV'}${iterator} ]` :
      `rml:logicalSource [ rml:source [ a rml:RelativePathSource ; rml:root rml:MappingDirectory ; rml:path "${table}.${format}" ] ; rml:referenceFormulation rml:${json ? 'JSONPath' : 'CSV'}${iterator} ]`;
  };
  const object = (pom) => {
    if (pom.join) {
      return `${term}:parentTriplesMap <#cities> ; ${term}:joinCondition [ ${term}:child "${ref('city_id')}" ; ${term}:parent "${ref('id')}" ]`;
    }
    if (pom.template) {
      return `${term}:template "${template(pom.template)}"`;
    }
    return `rml:reference "${ref(pom.reference)}"${pom.datatype ? ` ; ${term}:datatype xsd:${pom.datatype}` : ''}${pom.language ? ` ; ${term}:language "${pom.language}"` : ''}`;
  };
  const maps = Object.entries(WORKLOADS[workload]).map(([ table, poms ]) => {
    const [ path_, type ] = table === 'people' ? [ 'person', 'Person' ] : [ 'city', 'City' ];
    return `<#${table}> a ${term}:TriplesMap ;
  ${source(table)} ;
  ${term}:subjectMap [ ${term}:template "${template(`http://example.org/${path_}/{id}`)}" ; ${term}:class ex:${type} ] ;
${poms.map(pom => `  ${term}:predicateObjectMap [ ${term}:predicate ex:${pom.predicate} ; ${term}:objectMap [ ${object(pom)} ] ]`).join(' ;\n')} .`;
  });
  return `@base <http://example.org/mapping> .
@prefix ex: <http://example.org/ns#> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
${legacy ?
    '@prefix rr: <http://www.w3.org/ns/r2rml#> .\n@prefix rml: <http://semweb.mmlab.be/ns/rml#> .\n@prefix ql: <http://semweb.mmlab.be/ns/ql#> .' :
    '@prefix rml: <http://w3id.org/rml/> .'}

${maps.join('\n\n')}
`;
}

for (const size of process.argv.slice(2).map(Number)) {
  const dir = path.join(__dirname, 'data', String(size));
  fs.mkdirSync(dir, { recursive: true });
  const rand = random(42);
  const pick = list => list[Math.floor(rand() * list.length)];
  const cities = Math.max(10, size / 10);
  writeTable(path.join(dir, 'people'), PEOPLE, size, (i) => {
    const first = pick(FIRST);
    const last = pick(LAST);
    const row = {
      id: String(i),
      name: `${first} ${last} ${i}`,
      age: String(18 + Math.floor(rand() * 70)),
      email: `${first.toLowerCase()}.${i}@example.org`,
      country: pick(COUNTRY),
      city_id: String(1 + Math.floor(rand() * cities)),
    };
    for (const attr of ATTRS) {
      row[attr] = `${attr}-${Math.floor(rand() * 1e9).toString(36)}`;
    }
    return row;
  }, 'people');
  writeTable(path.join(dir, 'cities'), CITIES, cities, i => ({ id: String(i), name: `City ${i}` }), 'cities');
  for (const workload of Object.keys(WORKLOADS)) {
    for (const format of [ 'csv', 'json' ]) {
      fs.writeFileSync(path.join(dir, `${workload}-${format}.ttl`), mapping(workload, format, size, false));
      fs.writeFileSync(path.join(dir, `${workload}-${format}.legacy.ttl`), mapping(workload, format, size, true));
    }
  }
  console.log(`data/${size}: ${size} people, ${cities} cities, ${(fs.statSync(path.join(dir, 'people.csv')).size / 1e6).toFixed(1)} MB CSV, ${(fs.statSync(path.join(dir, 'people.json')).size / 1e6).toFixed(1)} MB JSON`);
}
