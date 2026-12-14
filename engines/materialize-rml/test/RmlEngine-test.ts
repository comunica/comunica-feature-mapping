import { readFileSync } from 'node:fs';
import type { RequestListener } from 'node:http';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import type * as RDF from '@rdfjs/types';
import 'jest-rdf';
import { DataFactory } from 'rdf-data-factory';
import { RmlEngine } from '../lib/RmlEngine';
import { withSparqlEndpoint } from './withSparqlEndpoint';

const DF = new DataFactory();
const assets = path.join(__dirname, 'assets');
const person = (id: number): RDF.NamedNode => DF.namedNode(`http://example.org/person/${id}`);
const ex = (localName: string): RDF.NamedNode => DF.namedNode(`http://example.org/${localName}`);
const foaf = (localName: string): RDF.NamedNode => DF.namedNode(`http://xmlns.com/foaf/0.1/${localName}`);
const xsd = (localName: string): RDF.NamedNode => DF.namedNode(`http://www.w3.org/2001/XMLSchema#${localName}`);
const type = DF.namedNode('http://www.w3.org/1999/02/22-rdf-syntax-ns#type');

describe('System test: RmlEngine', () => {
  let engine: RmlEngine;

  beforeEach(() => {
    engine = new RmlEngine();
  });

  it('should generate the quads of a mapping over CSV files', async() => {
    const quads = await engine.materialize(readFileSync(path.join(assets, 'mapping.ttl'), 'utf8'), {
      baseIRI: 'http://example.org/',
      mappingDirectory: `${pathToFileURL(assets).href}/`,
    });

    await expect(quads.toArray()).resolves.toBeRdfIsomorphic([
      DF.quad(person(1), type, foaf('Person')),
      DF.quad(person(1), foaf('name'), DF.literal('Alice', 'en')),
      DF.quad(person(1), ex('id'), DF.literal('1', xsd('integer'))),
      DF.quad(person(1), ex('address'), DF.blankNode('address1'), ex('addresses')),
      DF.quad(person(1), ex('livesIn'), ex('city/Ghent')),
      // Bob has no city, so he lives nowhere
      DF.quad(person(2), type, foaf('Person')),
      DF.quad(person(2), foaf('name'), DF.literal('Bob', 'en')),
      DF.quad(person(2), ex('id'), DF.literal('2', xsd('integer'))),
      DF.quad(person(2), ex('address'), DF.blankNode('address2'), ex('addresses')),
      DF.quad(person(3), type, foaf('Person')),
      DF.quad(person(3), foaf('name'), DF.literal('Carol, PhD', 'en')),
      DF.quad(person(3), ex('id'), DF.literal('3', xsd('integer'))),
      DF.quad(person(3), ex('address'), DF.blankNode('address3'), ex('addresses')),
      DF.quad(person(3), ex('livesIn'), ex('city/Bruges')),
      // A graph map that generates no graph for Bob does not hide his quad in the default graph
      ...[ 1, 2, 3 ].map(id => DF.quad(person(id), ex('known'), DF.literal('true', xsd('boolean')))),
      DF.quad(person(1), ex('known'), DF.literal('true', xsd('boolean')), ex('graph/Ghent')),
      DF.quad(person(3), ex('known'), DF.literal('true', xsd('boolean')), ex('graph/Bruges')),
      DF.quad(ex('city/Ghent'), ex('country'), DF.literal('Belgium')),
      DF.quad(ex('city/Bruges'), ex('country'), DF.literal('Belgium')),
    ]);
  });

  /**
   * Run an HTTP server while a test runs.
   * @param handler The handler of the requests of the server.
   * @param test The test, which gets the URL of the server.
   */
  async function withServer(handler: RequestListener, test: (url: string) => Promise<void>): Promise<void> {
    const server = createServer(handler);
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    try {
      await test(`http://127.0.0.1:${(<AddressInfo> server.address()).port}/`);
    } finally {
      server.close();
    }
  }

  it('should read a source over HTTP', async() => {
    await withServer((_, response) => {
      response.setHeader('content-type', 'text/csv');
      response.end(readFileSync(path.join(assets, 'people.csv')));
    }, async(url) => {
      const quads = await engine.materialize(`
@prefix rml: <http://w3id.org/rml/> .
<http://example.org/PersonMap> rml:logicalSource [ rml:source [ rml:root rml:MappingDirectory ; rml:path "people.csv" ] ] ;
  rml:subjectMap [ rml:template "http://example.org/person/{id}" ] ;
  rml:predicateObjectMap [ rml:predicate <http://example.org/a> ; rml:object <http://example.org/b> ] .`, {
        mappingDirectory: url,
      });
      await expect(quads.toArray()).resolves
        .toBeRdfIsomorphic([ 1, 2, 3 ].map(id => DF.quad(person(id), ex('a'), ex('b'))));
    });
  });

  it('should read the solutions of a query from a SPARQL endpoint', async() => {
    const queries = await withSparqlEndpoint([
      DF.quad(person(1), foaf('name'), DF.literal('Alice', 'en')),
      // A record without a name generates no name
      DF.quad(person(2), foaf('knows'), person(1)),
    ], async(url) => {
      const quads = await engine.materialize(`
@prefix rml: <http://w3id.org/rml/> .
@prefix sd: <http://www.w3.org/ns/sparql-service-description#> .
<http://example.org/PersonMap> rml:logicalSource [
    rml:source [ a sd:Service ; sd:endpoint <${url}> ] ;
    rml:iterator "SELECT ?person ?name WHERE { ?person ?p ?o OPTIONAL { ?person <http://xmlns.com/foaf/0.1/name> ?name } }"
  ] ;
  rml:subjectMap [ rml:reference "person.value" ] ;
  rml:predicateObjectMap [
    rml:predicate <http://xmlns.com/foaf/0.1/name> ;
    rml:objectMap [ rml:reference "name.value" ; rml:languageMap [ rml:reference "name.xml:lang" ] ]
  ] .`);
      await expect(quads.toArray()).resolves.toBeRdfIsomorphic([
        DF.quad(person(1), foaf('name'), DF.literal('Alice', 'en')),
      ]);
    });
    // The endpoint gets a request for its description, and a single query, which also selects the values of the
    // references, without a count
    expect(queries).toEqual([ undefined, expect.stringContaining('( LANG( ?name ) AS ') ]);
  });

  it('should give the fields of the terms of SPARQL JSON results, which a blank node has no value of', async() => {
    const xsdInteger = DF.namedNode('http://www.w3.org/2001/XMLSchema#integer');
    const objects = [ ex('o'), DF.blankNode('b'), DF.literal('30', xsdInteger), DF.literal('Bob', 'en') ];
    await withSparqlEndpoint(objects.map(object => DF.quad(ex('s'), ex('p'), object)), async(url) => {
      const fieldMaps = [ 'type', 'value', 'datatype', 'xml:lang' ].map(field => `
<http://example.org/${field}Map> rml:logicalSource ex:Source ;
  rml:subjectMap [ rml:constant ex:s ] ;
  rml:predicateObjectMap [ rml:predicate ex:${field.replace(':', '_')} ; rml:objectMap [ rml:reference "o.${field}" ] ] .`);
      const quads = await engine.materialize(`
@prefix rml: <http://w3id.org/rml/> .
@prefix sd: <http://www.w3.org/ns/sparql-service-description#> .
@prefix ex: <http://example.org/> .
ex:Source rml:source [ a sd:Service ; sd:endpoint <${url}> ] ;
  rml:iterator "SELECT ?o WHERE { <http://example.org/s> <http://example.org/p> ?o }" .
${fieldMaps.join('\n')}`);
      await expect(quads.toArray()).resolves.toBeRdfIsomorphic([
        ...[ 'uri', 'bnode', 'literal' ].map(type => DF.quad(ex('s'), ex('type'), DF.literal(type))),
        ...[ 'http://example.org/o', '30', 'Bob' ].map(value => DF.quad(ex('s'), ex('value'), DF.literal(value))),
        DF.quad(ex('s'), ex('datatype'), DF.literal(xsdInteger.value)),
        DF.quad(ex('s'), ex('xml_lang'), DF.literal('en')),
      ]);
    });
  });

  it('should read the solutions of a query over an RDF document, as SPARQL CSV results', async() => {
    const quads = await engine.materialize(`
@prefix rml: <http://w3id.org/rml/> .
@prefix formats: <http://www.w3.org/ns/formats/> .
<http://example.org/PersonMap> rml:logicalSource [
    rml:source [ rml:root rml:MappingDirectory ; rml:path "people.ttl" ] ;
    rml:referenceFormulation formats:SPARQL_Results_CSV ;
    rml:iterator """
      PREFIX foaf: <http://xmlns.com/foaf/0.1/>
      SELECT * WHERE { ?person foaf:name ?name OPTIONAL { ?person foaf:age ?age } }"""
  ] ;
  rml:subjectMap [ rml:reference "person" ] ;
  rml:predicateObjectMap [ rml:predicate <http://xmlns.com/foaf/0.1/name> ; rml:objectMap [ rml:reference "name" ] ] ;
  rml:predicateObjectMap [ rml:predicate <http://xmlns.com/foaf/0.1/age> ; rml:objectMap [ rml:reference "age" ] ] .`, {
      mappingDirectory: `${pathToFileURL(assets).href}/`,
    });
    // CSV results have no datatypes or languages
    await expect(quads.toArray()).resolves.toBeRdfIsomorphic([
      DF.quad(person(1), foaf('name'), DF.literal('Alice')),
      DF.quad(person(1), foaf('age'), DF.literal('30')),
      DF.quad(person(2), foaf('name'), DF.literal('Bob')),
    ]);
  });

  it('should read an RDF document once for the triples maps of its SPARQL logical source', async() => {
    let requests = 0;
    await withServer((_, response) => {
      requests++;
      response.setHeader('content-type', 'text/turtle');
      response.setHeader('cache-control', 'max-age=60');
      response.end(readFileSync(path.join(assets, 'people.ttl')));
    }, async(url) => {
      const quads = await engine.materialize(`
@prefix rml: <http://w3id.org/rml/> .
@prefix formats: <http://www.w3.org/ns/formats/> .
@prefix ex: <http://example.org/> .
ex:People rml:source [ rml:root rml:MappingDirectory ; rml:path "people.ttl" ] ;
  rml:referenceFormulation formats:SPARQL_Results_CSV ;
  rml:iterator "SELECT * WHERE { ?person <http://xmlns.com/foaf/0.1/name> ?name }" .
ex:NameMap rml:logicalSource ex:People ;
  rml:subjectMap [ rml:reference "person" ] ;
  rml:predicateObjectMap [ rml:predicate <http://xmlns.com/foaf/0.1/name> ; rml:objectMap [ rml:reference "name" ] ] .
ex:PersonMap rml:logicalSource ex:People ;
  rml:subjectMap [ rml:reference "person" ; rml:class <http://xmlns.com/foaf/0.1/Person> ] .`, { mappingDirectory: url });
      await expect(quads.toArray()).resolves.toBeRdfIsomorphic([ 1, 2 ].flatMap(id => [
        DF.quad(person(id), foaf('name'), DF.literal(id === 1 ? 'Alice' : 'Bob')),
        DF.quad(person(id), DF.namedNode('http://www.w3.org/1999/02/22-rdf-syntax-ns#type'), foaf('Person')),
      ]));
    });
    expect(requests).toBe(1);
  });

  it('should generate the quads of a mapping in JSON-LD', async() => {
    const quads = await engine.materialize(JSON.stringify({
      '@context': { '@vocab': 'http://w3id.org/rml/' },
      '@id': 'http://example.org/PersonMap',
      logicalSource: { source: { root: { '@id': 'http://w3id.org/rml/MappingDirectory' }, path: 'people.csv' }},
      subjectMap: { template: 'http://example.org/person/{id}' },
      predicateObjectMap: {
        predicate: { '@id': 'http://example.org/a' },
        object: { '@id': 'http://example.org/b' },
      },
    }), {
      mappingDirectory: `${pathToFileURL(assets).href}/`,
      mappingMediaType: 'application/ld+json',
    });
    await expect(quads.toArray()).resolves
      .toBeRdfIsomorphic([ 1, 2, 3 ].map(id => DF.quad(person(id), ex('a'), ex('b'))));
  });

  it('should reject a mapping that generates an invalid IRI', async() => {
    const quads = await engine.materialize(`
@prefix rml: <http://w3id.org/rml/> .
<http://example.org/PersonMap> rml:logicalSource [ rml:source [ rml:root rml:MappingDirectory ; rml:path "people.csv" ] ] ;
  rml:subjectMap [ rml:reference "name" ] ;
  rml:predicateObjectMap [ rml:predicate <http://example.org/a> ; rml:object <http://example.org/b> ] .`, {
      baseIRI: 'http://example.org/',
      mappingDirectory: `${pathToFileURL(assets).href}/`,
    });
    await expect(quads.toArray()).rejects
      .toThrow(`The mapping generates the invalid IRI 'http://example.org/Carol, PhD'`);
  });

  it('should reject a non-ASCII referenced value as a URI, but not as an IRI', async() => {
    const materialize = (termType: string): Promise<RDF.Quad[]> => engine.materialize(`
@prefix rml: <http://w3id.org/rml/> .
<http://example.org/PageMap> rml:logicalSource [ rml:source [ rml:root rml:MappingDirectory ; rml:path "homepages.csv" ] ] ;
  rml:subjectMap [ rml:reference "homepage" ; rml:termType ${termType} ] ;
  rml:predicateObjectMap [ rml:predicate <http://example.org/a> ; rml:object <http://example.org/b> ] .`, {
      baseIRI: 'http://example.org/',
      mappingDirectory: `${pathToFileURL(assets).href}/`,
    }).then(quads => quads.toArray());
    await expect(materialize('rml:IRI')).resolves.toBeRdfIsomorphic([ DF.quad(ex('Zoë'), ex('a'), ex('b')) ]);
    await expect(materialize('rml:URI')).rejects
      .toThrow(`The mapping generates the invalid URI 'http://example.org/Zoë'`);
  });

  it('should reject a referenced value that is not in the lexical space of its datatype', async() => {
    const quads = await engine.materialize(`
@prefix rml: <http://w3id.org/rml/> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
<http://example.org/PersonMap> rml:logicalSource [ rml:source [ rml:root rml:MappingDirectory ; rml:path "people.csv" ] ] ;
  rml:subjectMap [ rml:template "http://example.org/person/{id}" ] ;
  rml:predicateObjectMap [
    rml:predicate <http://example.org/a> ;
    rml:objectMap [ rml:reference "name" ; rml:datatype xsd:integer ]
  ] .`, { mappingDirectory: `${pathToFileURL(assets).href}/` });
    await expect(quads.toArray()).rejects
      .toThrow(`The mapping generates the ill-typed literal "Alice"^^<http://www.w3.org/2001/XMLSchema#integer>`);
  });

  it('should scope generated blank nodes to the graph of their quads', async() => {
    const quads = await (await engine.materialize(`
@prefix rml: <http://w3id.org/rml/> .
@prefix ex: <http://example.org/> .
ex:PersonMap rml:logicalSource [ rml:source [ rml:root rml:MappingDirectory ; rml:path "people.csv" ] ] ;
  rml:subjectMap [
    rml:template "person {id}" ;
    rml:termType rml:BlankNode ;
    rml:graph rml:defaultGraph, ex:people ;
    rml:graphMap [ rml:template "person {id}" ; rml:termType rml:BlankNode ]
  ] ;
  rml:predicateObjectMap [
    rml:predicate ex:self ;
    rml:objectMap [ rml:template "person {id}" ; rml:termType rml:BlankNode ]
  ] ;
  rml:predicateObjectMap [ rml:predicate ex:fresh ; rml:objectMap [ rml:termType rml:BlankNode ] ] .`, {
      mappingDirectory: `${pathToFileURL(assets).href}/`,
    })).toArray();

    // Per predicate: the default graph, a named graph, and a blank node graph per person, for each of the 3 people
    expect(quads).toHaveLength(2 * 3 * 3);
    const selfQuads = quads.filter(quad => quad.predicate.equals(ex('self')));
    const freshQuads = quads.filter(quad => quad.predicate.equals(ex('fresh')));
    for (const { subject, object, graph } of selfQuads) {
      expect(subject.termType).toBe('BlankNode');
      // The same value gives the same blank node within a graph, which is no blank node of another graph
      expect(object).toEqual(subject);
      expect(selfQuads.filter(quad => quad.subject.equals(subject)).map(quad => quad.graph)).toEqual([ graph ]);
      // A blank node map without expression gives the record one blank node in each graph too
      expect(freshQuads.filter(quad => quad.subject.equals(subject))).toHaveLength(1);
    }
    expect(new Set(freshQuads.map(quad => quad.object.value)).size).toBe(freshQuads.length);
    // A graph is in no graph, so its blank node is that of its value in the default graph, where quads can describe it
    const blankGraphs = quads.map(quad => quad.graph).filter(graph => graph.termType === 'BlankNode');
    expect(new Set(blankGraphs.map(graph => graph.value)).size).toBe(3);
    for (const graph of blankGraphs) {
      expect(selfQuads.filter(quad => quad.subject.equals(graph)).map(quad => quad.graph.termType))
        .toEqual([ 'DefaultGraph' ]);
    }
  });
});
