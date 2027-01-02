import { readFileSync } from 'node:fs';
import type { RequestListener } from 'node:http';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { IQuerySourceUnidentifiedRml } from '@comunica/actor-query-source-identify-rml';
import type { QuerySourceUnidentified } from '@comunica/types';
import type * as RDF from '@rdfjs/types';
import { Store } from 'n3';
import { DataFactory } from 'rdf-data-factory';
import { RdfStore } from 'rdf-stores';
import { termToString } from 'rdf-string';
import { RmlEngine } from '../../materialize-rml/lib/RmlEngine';
import { QueryEngine } from '../lib/QueryEngine';

const DF = new DataFactory();
const ex = (localName: string): RDF.NamedNode => DF.namedNode(`http://example.org/${localName}`);
// The mapping of the materialization engine, over two CSV files
const assets = path.join(__dirname, '../../materialize-rml/test/assets');
const mappingPath = path.join(assets, 'mapping.ttl');
const mapping: QuerySourceUnidentified = { type: 'rml', value: pathToFileURL(mappingPath).href };
const prefixes = `
PREFIX ex: <http://example.org/>
PREFIX foaf: <http://xmlns.com/foaf/0.1/>
PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>`;
// A mapping of the links and versions of nodes, in a CSV file next to it
const NODES_MAPPING = `
@prefix rml: <http://w3id.org/rml/> .
@prefix ex: <http://example.org/> .
ex:Map a rml:TriplesMap ;
  rml:logicalSource [
    rml:referenceFormulation rml:CSV ;
    rml:source [ a rml:RelativePathSource ; rml:root rml:MappingDirectory ; rml:path "nodes.csv" ]
  ] ;
  rml:subjectMap [ rml:template "http://example.org/node{id}" ] ;
  rml:predicateObjectMap [
    rml:predicate ex:next ; rml:objectMap [ rml:template "http://example.org/node{next}" ]
  ] ;
  rml:predicateObjectMap [ rml:predicate ex:version ; rml:objectMap [ rml:reference "version" ] ] .`;

describe('System test: QuerySparqlRml', () => {
  let engine: QueryEngine;
  let materialized: Store;

  /**
   * Evaluate a query, and serialize its solutions so that they can be compared.
   * @param query The select query.
   * @param sources The sources to query.
   * @param unionDefaultGraph If the default graph is the union of all graphs.
   * @return The sorted solutions, in which blank nodes have no label, as labels differ between sources.
   */
  async function querySolutions(
    query: string,
    sources: QuerySourceUnidentified[],
    unionDefaultGraph = false,
  ): Promise<string[]> {
    const bindingsStream = await engine.queryBindings(`${prefixes}\n${query}`, { sources, unionDefaultGraph });
    return (await bindingsStream.toArray()).map(bindings => [ ...bindings ]
      .map(([ variable, term ]) => `${variable.value}=${term.termType === 'BlankNode' ? '_:' : termToString(term)}`)
      .sort()
      .join(' ')).sort();
  }

  /**
   * Run an HTTP server while a test runs.
   * @param listener Handles the requests.
   * @param test The test, which gets the URL of the server.
   */
  async function withServer(listener: RequestListener, test: (url: string) => Promise<void>): Promise<void> {
    const server = createServer(listener);
    await new Promise<void>(resolve => server.listen(0, resolve));
    try {
      await test(`http://localhost:${(<AddressInfo> server.address()).port}/`);
    } finally {
      server.close();
    }
  }

  /**
   * Serve a Turtle document over HTTP while a test runs.
   * @param turtle The document.
   * @param test The test, which gets the URL of the document.
   */
  function withServedTurtle(turtle: string, test: (url: string) => Promise<void>): Promise<void> {
    return withServer((_, response) => {
      response.setHeader('content-type', 'text/turtle');
      response.end(turtle);
    }, test);
  }

  beforeAll(async() => {
    const quads = await new RmlEngine().materialize(
      readFileSync(mappingPath, 'utf8'),
      { mappingDirectory: `${pathToFileURL(assets).href}/` },
    );
    materialized = new Store(await quads.toArray());
  });

  beforeEach(() => {
    engine = new QueryEngine();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each<[string, string, { unionDefaultGraph?: boolean; isEmpty?: boolean }?]>([
    [ 'a single pattern', 'SELECT * WHERE { ?person foaf:name ?name }' ],
    [ 'a pattern of only variables', 'SELECT * WHERE { ?s ?p ?o }' ],
    [ 'a subject', 'SELECT * WHERE { <http://example.org/person/1> ?p ?o }' ],
    [ 'a join over a referencing object map', `
      SELECT ?name ?country WHERE { ?person foaf:name ?name ; ex:livesIn ?city . ?city ex:country ?country }` ],
    [ 'a referencing object map over the same logical source', 'SELECT * WHERE { ?person ex:hometown ?city }' ],
    [ 'a referencing object map that joins on templates', 'SELECT * WHERE { ?person ex:birthplace ?city }' ],
    [ 'a join without solutions', 'SELECT * WHERE { ?subject foaf:name ?name ; ex:country ?country }', {
      isEmpty: true,
    }],
    [ 'a predicate that is not generated', 'SELECT * WHERE { ?s ex:unknown ?o }', { isEmpty: true }],
    [ 'named graphs', 'SELECT * WHERE { GRAPH ?graph { ?person ex:known ?known } }' ],
    [ 'a named graph', `
      SELECT * WHERE { GRAPH ex:addresses { ?person ex:address ?address } FILTER(isBlank(?address)) }` ],
    [ 'an optional and a filter', `
      SELECT ?name ?city WHERE {
        ?person foaf:name ?name OPTIONAL { ?person ex:livesIn ?city } FILTER(?name != "Alice"@en)
      }` ],
    [ 'a bind next to a sub-SELECT that lists its variable without binding it', `
      SELECT ?name ?x WHERE {
        { ?person foaf:name ?name BIND(ex:a AS ?x) } { SELECT ?person ?x WHERE { ?person ex:livesIn ?city } }
      }` ],
    [ 'an aggregate', 'SELECT ?p (COUNT(*) AS ?count) WHERE { ?s ?p ?o } GROUP BY ?p' ],
    [ 'a quad that several records generate', 'SELECT * WHERE { ?city ex:country "Belgium" . ?s a foaf:Person }' ],
    [ 'a class next to properties of its triples map', `
      SELECT * WHERE { ?person a foaf:Person ; foaf:name ?name ; ex:id ?id }` ],
    [ 'a property path', 'SELECT * WHERE { ?person ex:livesIn+/ex:country ?country }' ],
    [ 'a property path of zero steps', 'SELECT * WHERE { ?subject ex:livesIn* ?object }' ],
    [ 'a join on a property path of zero steps', 'SELECT * WHERE { ?person ex:livesIn? ?object ; foaf:name ?name }' ],
    [ 'a union with a join on a property path', `
      SELECT * WHERE { { ?person ex:livesIn+ ?city ; ex:livesIn ?home } UNION { VALUES ?person { ex:unknown } } }` ],
    [ 'a property path in any graph', 'SELECT * WHERE { GRAPH ?graph { ?person ex:address* ?address } }' ],
    [ 'a filter that exists in a named graph', `
      SELECT * WHERE { ?person foaf:name ?name FILTER EXISTS { GRAPH ex:addresses { ?person ex:address ?address } } }` ],
    [ 'a minus with a property path of a predicate that is not generated', `
      SELECT * WHERE { ?person ex:livesIn ?city MINUS { ?city ex:unknown? <http://example.org/city/Ghent> } }` ],
    [ 'a filter on patterns that do not exist', `
      SELECT * WHERE { ?person foaf:name ?name FILTER NOT EXISTS { ?person ex:livesIn ?city } }` ],
    [ 'a filter on a property path that exists', `
      SELECT * WHERE { ?person foaf:name ?name FILTER EXISTS { ?person ex:livesIn+/ex:country "Belgium" } }` ],
    [ 'a filter on a property path of zero steps from a bound node that exists', `
      SELECT * WHERE { ?person foaf:name ?name FILTER EXISTS { ?person ex:livesIn* ?node . ?node ex:country ?country } }` ],
    [ 'a filter on a property path of zero steps from any node that exists', `
      SELECT * WHERE { ?person foaf:name ?name FILTER EXISTS { ?node ex:livesIn* ?person . ?node ex:id ?id } }` ],
    [ 'a filter on a property path of zero steps and a filter that exist', `
      SELECT * WHERE { ?person foaf:name ?name FILTER EXISTS { ?person ex:unknown* ?node FILTER(xsd:boolean("true")) } }` ],
    [ 'a filter on a value of a bound variable that exists', `
      SELECT * WHERE { ?person ex:livesIn ?city FILTER EXISTS { VALUES ?city { <http://example.org/city/Ghent> } } }` ],
    [ 'a blank node of a pattern and a property path', `
      SELECT * WHERE { GRAPH ex:addresses { ?person ex:address ?address . ?other ex:address+ ?address } }` ],
    [ 'a property path over the union of all graphs', 'SELECT * WHERE { ?person ex:address+ ?address }', {
      unionDefaultGraph: true,
    }],
    [ 'the union of all graphs as default graph', 'SELECT * WHERE { ?person ex:address ?address }', {
      unionDefaultGraph: true,
    }],
  ])('should answer %s like over the materialized quads', async(_, query, { unionDefaultGraph, isEmpty } = {}) => {
    const expected = await querySolutions(query, [ materialized ], unionDefaultGraph);
    expect(expected.length === 0).toBe(isEmpty === true);
    await expect(querySolutions(query, [ mapping ], unionDefaultGraph)).resolves.toEqual(expected);
  });

  // TODO: the dataset clauses wait for https://github.com/comunica/comunica/pull/2119, as Comunica only applies them when
  // it evaluates them, and the patterns are already unfolded or assigned to a store of the default graph then
  // eslint-disable-next-line jest/no-disabled-tests
  it.skip.each([
    [ 'a default graph of a dataset clause', 'SELECT * FROM ex:addresses WHERE { ?person ex:address ?address }' ],
    [ 'a property path over a dataset clause', 'SELECT * FROM ex:addresses WHERE { ?person ex:address+ ?address }' ],
    [ 'a named graph of a dataset clause', `
      SELECT * FROM NAMED ex:addresses FROM NAMED ex:other WHERE { GRAPH ?graph { ?person ?predicate ?object } }` ],
  ])('should answer %s like over the materialized quads', async(_, query) => {
    const expected = await querySolutions(query, [ materialized ]);
    expect(expected.length).toBeGreaterThan(0);
    await expect(querySolutions(query, [ mapping ])).resolves.toEqual(expected);
  });

  // Not over the materialized quads, for which Comunica gives the same wrong solutions
  // eslint-disable-next-line jest/no-disabled-tests
  it.skip.each([
    // TODO: waits for the release of https://github.com/comunica/comunica/pull/2189
    [ 'alternatives of which all quads are in a named graph', `
      SELECT ?person WHERE { GRAPH ex:addresses { ?person (ex:address|ex:unknown)+ ?address } }`, `
      SELECT ?person WHERE { GRAPH ex:addresses { ?person ex:address ?address } }` ],
    // TODO: waits for the release of https://github.com/comunica/comunica/pull/2167
    [ 'a sequence of negated predicates', `
      SELECT ?end WHERE { <http://example.org/person/1> (!foaf:name/!foaf:name)+ ?end }`, `
      SELECT ?end WHERE { <http://example.org/person/1> ex:livesIn/ex:country ?end }` ],
  ])('should answer a property path with %s like the patterns that it matches', async(_, pathQuery, patternQuery) => {
    const expected = await querySolutions(patternQuery, [ mapping ]);
    expect(expected.length).toBeGreaterThan(0);
    await expect(querySolutions(pathQuery, [ mapping ])).resolves.toEqual(expected);
  });

  it.each([
    [ 'a pattern', '?node ex:next ?next' ],
    [ 'an EXISTS', '?node ex:next ?next FILTER EXISTS { ?node ex:version ?version }' ],
    [ 'a recursive property path', '?node ex:next+ ?next' ],
    [ 'a property path that is unfolded when it is evaluated', 'ex:node1 ex:next? ?next' ],
  ])('should not send the credentials of a mapping to another origin for %s', async(_, pattern) => {
    const dataCredentials: (string | undefined)[] = [];
    await withServer((request, response) => {
      dataCredentials.push(request.headers.authorization);
      response.end('id,next,version\n1,2,v1\n');
    }, dataUrl => withServedTurtle(NODES_MAPPING.replace('rml:MappingDirectory', `"${dataUrl}"`), async(url) => {
      const source: QuerySourceUnidentified = { type: 'rml', value: url, context: { httpAuth: 'user:password' }};
      const solutions = await querySolutions(`SELECT * WHERE { ${pattern} }`, [ source ]);
      expect(solutions.length).toBeGreaterThan(0);
    }));
    expect(new Set(dataCredentials)).toEqual(new Set([ undefined ]));
  });

  it.each([
    [ 'INSERT', 'a pattern', 'INSERT { ?node ex:copy ?next } WHERE { ?node ex:next ?next }' ],
    [ 'INSERT', 'a property path', 'INSERT { ?node ex:copy ?next } WHERE { ?node ex:next+ ?next }' ],
    [ 'DELETE', 'a property path', 'DELETE { ?node ex:copy ?next } WHERE { ?node ex:next+ ?next }' ],
  ])('should reject an %s with %s of which the data can not be read', async(_, __, update) => {
    await withServer((request, response) => {
      response.statusCode = 500;
      response.end();
    }, dataUrl => withServedTurtle(NODES_MAPPING.replace('rml:MappingDirectory', `"${dataUrl}"`), async(url) => {
      const sources: [QuerySourceUnidentified] = [{ type: 'rml', value: url }];
      await expect(engine.queryVoid(`${prefixes} ${update}`, { sources, destination: new Store() }))
        .rejects.toThrow('Could not retrieve');
    }));
  });

  it.each<[string, string, Record<string, number>]>([
    // How many quads of each predicate the query is expected to load into the store
    [ 'the predicate of a recursive path', '?s ex:p1+ ?o', { p1: 3 }],
    [ 'the predicates of two recursive paths', '?s1 ex:p1+ ?o1 . ?s2 ex:p2+ ?o2', { p1: 3, p2: 2 }],
    [ 'the predicate of a recursive path, and not of a pattern', '?s ex:p1+ ?o1 ; ex:p2 ?o2', { p1: 3 }],
    [ 'the predicate that is read repeatedly from a known node', 'ex:n1 ex:p1* ?o1 ; ex:p2? ?o2', { p1: 3 }],
    // Such a path matches each node with itself, so also the nodes that only have other predicates
    [ 'all predicates, for paths of zero steps from any node', '?s1 ex:p1* ?o1 . ?s2 ex:p2? ?o2', {
      p1: 3,
      p2: 2,
      p3: 1,
    }],
    [ 'no predicates, for patterns', '?s ex:p1 ?o1 ; ex:p2 ?o2', {}],
  ])('should only load the quads of %s', async(_, pattern, expected) => {
    const createStore = jest.spyOn(RdfStore, 'createOrdered');
    await withServer((request, response) => {
      if (request.url === '/mapping.ttl') {
        response.setHeader('content-type', 'text/turtle');
        response.end(`
          @prefix rml: <http://w3id.org/rml/> .
          @prefix ex: <http://example.org/> .
          [] a rml:TriplesMap ;
            rml:logicalSource [
              rml:source [ a rml:RelativePathSource ; rml:root rml:MappingDirectory ; rml:path "nodes.csv" ] ;
              rml:referenceFormulation rml:CSV
            ] ;
            rml:subjectMap [ rml:template "http://example.org/n{id}" ] ;
            rml:predicateObjectMap ${[ 'p1', 'p2', 'p3' ].map(predicate =>
              `[ rml:predicate ex:${predicate} ; rml:objectMap [ rml:template "http://example.org/n{${predicate}}" ] ]`)
              .join(' , ')} .`);
      } else {
        response.end('id,p1,p2,p3\n1,2,3,4\n2,3,1,\n3,4,,\n');
      }
    }, async(url) => {
      const source: QuerySourceUnidentified = { type: 'rml', value: `${url}mapping.ttl` };
      const solutions = await querySolutions(`SELECT * WHERE { ${pattern} }`, [ source ]);
      expect(solutions.length).toBeGreaterThan(0);
    });
    const loaded: Record<string, number> = {};
    for (const { value: store } of createStore.mock.results) {
      for (const { predicate } of (<RdfStore> store).getQuads()) {
        const name = predicate.value.replace('http://example.org/', '');
        loaded[name] = (loaded[name] ?? 0) + 1;
      }
    }
    expect(loaded).toEqual(expected);
  });

  it.each<[string, string, QuerySourceUnidentified[]]>([
    [ 'a property path', 'ex:next+', []],
    [ 'a property path with alternatives', '(ex:next|ex:version)+', []],
    [ 'a property path over several sources', 'ex:next+', [ new Store() ]],
  ])('should not load any quads to explain the logical plan of %s', async(_, predicatePath, otherSources) => {
    let reads = 0;
    await withServer((request, response) => {
      if (request.url === '/mapping.ttl') {
        response.setHeader('content-type', 'text/turtle');
        response.end(NODES_MAPPING);
      } else {
        reads++;
        response.end('id,next,version\n1,2,v1\n');
      }
    }, async(url) => {
      const mappingSource: QuerySourceUnidentified = { type: 'rml', value: `${url}mapping.ttl` };
      const query = `${prefixes} SELECT * WHERE { ?node ${predicatePath} ?next }`;
      await engine.explain(query, { sources: [ mappingSource, ...otherSources ]}, 'logical');
      expect(reads).toBe(0);
      const solutions = await querySolutions(query, [ mappingSource, ...otherSources ]);
      expect(solutions.length).toBeGreaterThan(0);
      expect(reads).toBeGreaterThan(0);
    });
  });

  it.each<[string, string, (version: number) => string[]]>([
    [ 'a join', 'SELECT ?version WHERE { ?node ex:next ex:node3 ; ex:version ?version }', version =>
      [ `version="v${version}"` ] ],
    [ 'an optional', `
      SELECT ?version WHERE { ?node ex:next ex:node3 OPTIONAL { ?node ex:version ?version } }`, version =>
      [ `version="v${version}"` ] ],
    [ 'a property path', 'SELECT * WHERE { ?node ex:next+ ex:node3 }', () =>
      [ 'node=http://example.org/node1', 'node=http://example.org/node2' ] ],
    [ 'a NOT EXISTS', `
      SELECT ?number WHERE { VALUES ?number { "1" "2" } FILTER NOT EXISTS { ?node ex:next ex:node4 } }`, () =>
      [ 'number="1"', 'number="2"' ] ],
  ])('should answer %s over one read of changing data, and read it again for the next query', async(
    _,
    query,
    getSolutions,
  ) => {
    let reads = 0;
    await withServer((request, response) => {
      if (request.url === '/mapping.ttl') {
        response.setHeader('content-type', 'text/turtle');
        response.end(NODES_MAPPING);
      } else {
        reads++;
        response.end(`id,next,version\n1,2,v${reads}\n2,3,v${reads}\n`);
      }
    }, async(url) => {
      for (const version of [ 1, 2 ]) {
        await expect(querySolutions(query, [{ type: 'rml', value: `${url}mapping.ttl` }])).resolves
          .toEqual(getSolutions(version));
        expect(reads).toBe(version);
      }
    });
  });

  it('should close a source of which the query needs no more records', async() => {
    let isClosed = false;
    await withServer((request, response) => {
      if (request.url === '/mapping.ttl') {
        response.setHeader('content-type', 'text/turtle');
        response.end(NODES_MAPPING);
      } else {
        // The response never ends
        response.on('close', () => {
          isClosed = true;
        });
        response.write('id,next,version\n1,2,v1\n2,3,v1\n');
      }
    }, async(url) => {
      const sources = [{ type: 'rml', value: `${url}mapping.ttl` }];
      await expect(querySolutions('SELECT * WHERE { ?node ex:next ex:node2 } LIMIT 1', sources)).resolves
        .toEqual([ 'node=http://example.org/node1' ]);
      await new Promise(resolve => setTimeout(resolve, 50));
      expect(isClosed).toBe(true);
    });
  });

  describe('for a mapping with relative IRIs, in which two records generate the same quads', () => {
    const value = pathToFileURL(path.join(__dirname, 'assets/mapping.ttl')).href;
    const query = 'SELECT * WHERE { ?person a foaf:Person }';
    const people = [ 'person=http://example.org/person/1', 'person=http://example.org/person/2' ];
    const getSource = (options: Partial<IQuerySourceUnidentifiedRml>): IQuerySourceUnidentifiedRml =>
      ({ type: 'rml', value, ...options });

    it('should prepend the default base IRI to relative IRIs, and match each quad once', async() => {
      await expect(querySolutions(query, [ getSource({}) ])).resolves.toEqual(people);
    });

    it('should prepend the base IRI of the source to generated relative IRIs', async() => {
      await expect(querySolutions(query, [ getSource({ baseIRI: 'http://base.org/' }) ])).resolves
        .toEqual([ 'person=http://base.org/person/1', 'person=http://base.org/person/2' ]);
    });

    it('should generate the same blank nodes for the same scope only', async() => {
      // Every scope has an engine of its own, see the skipped test below
      const getAccounts = async(blankNodeScope?: string): Promise<string[]> => {
        const bindingsStream = await new QueryEngine().queryBindings(
          `${prefixes} SELECT DISTINCT ?account WHERE { ?person foaf:account ?account }`,
          { sources: [ getSource({ blankNodeScope }) ]},
        );
        return (await bindingsStream.toArray()).map(bindings => bindings.get('account')!.value).sort();
      };
      const accounts = await getAccounts('scope');
      expect(accounts).toHaveLength(2);
      await expect(getAccounts('scope')).resolves.toEqual(accounts);
      await expect(getAccounts('other scope')).resolves.not.toEqual(accounts);
      // The scope is the URL of the mapping by default
      await expect(getAccounts()).resolves.toEqual(await getAccounts(value));
    });

    it.each([
      [ 'a minus', 'MINUS { ?person foaf:knows ?known }' ],
      [ 'an optional', 'OPTIONAL { ?person foaf:knows ?known }' ],
      [ 'a filter on patterns that do not exist', 'FILTER NOT EXISTS { ?person foaf:knows ?known }' ],
    ])('should keep the solutions of %s over an empty logical source', async(_, pattern) => {
      await expect(querySolutions(`SELECT * WHERE { ?person a foaf:Person ${pattern} }`, [ getSource({}) ]))
        .resolves.toEqual(people);
    });

    // TODO: waits for Comunica to tell sources with the same URL and other options apart in its source cache
    // eslint-disable-next-line jest/no-disabled-tests
    it.skip('should tell the sources of one mapping with other options apart', async() => {
      await expect(querySolutions(query, [ getSource({ baseIRI: 'http://base.org/' }) ])).resolves.toHaveLength(2);
      await expect(querySolutions(query, [ getSource({ baseIRI: 'http://other.org/' }) ])).resolves
        .toEqual([ 'person=http://other.org/person/1', 'person=http://other.org/person/2' ]);
    });
  });

  it('should join the quads of a mapping with those of other sources', async() => {
    const population = new Store([ DF.quad(ex('city/Ghent'), ex('population'), DF.literal('1')) ]);
    const query = `SELECT ?name ?population WHERE { ?person foaf:name ?name ; ex:livesIn ?city . ?city ex:population ?population }`;
    const expected = await querySolutions(query, [ materialized, population ]);
    expect(expected).toHaveLength(1);
    await expect(querySolutions(query, [ mapping, population ])).resolves.toEqual(expected);
  });

  /**
   * Get the types of the operations in the plan of a query.
   * @param query The query.
   * @param sources The sources to query.
   * @return The type of each operation, in the order of the plan.
   */
  async function getPlanOperationTypes(query: string, ...sources: QuerySourceUnidentified[]): Promise<string[]> {
    const { data } = await engine.explain(`${prefixes} ${query}`, { sources }, 'logical');
    const operationTypes = JSON.stringify(data, (key, value) => key === 'metadata' ? undefined : value)
      .match(/"type":"[a-z]+"/gu);
    return (operationTypes ?? []).map(operationType => operationType.slice('"type":"'.length, -1));
  }

  it.each([
    [ 'patterns', 'SELECT * WHERE { ?person foaf:name ?name ; ex:livesIn ?city }' ],
    [ 'a sequence path', 'SELECT * WHERE { ?person ex:livesIn/ex:country ?country }' ],
    [ 'an inverse path', 'SELECT * WHERE { ?city ^ex:livesIn ?person }' ],
    [ 'an alternative path', 'SELECT * WHERE { ?person foaf:name|ex:id ?value }' ],
  ])('should unfold the mapping into the plan of %s', async(_, query) => {
    const operationTypes = await getPlanOperationTypes(query, mapping);
    expect(operationTypes).toContain('mappingsource');
    expect(operationTypes).not.toContain('pattern');
    expect(operationTypes).not.toContain('path');
  });

  it('should only read the logical source for the predicate of a pattern', async() => {
    // The class, foaf:name and foaf:account each read people.csv in a SOURCE operation of their own.
    const operationTypes = await getPlanOperationTypes('SELECT * WHERE { ?person foaf:name ?name }', mapping);
    expect(operationTypes.filter(type => type === 'mappingsource')).toHaveLength(1);
  });

  it('should push an assertion into the patterns of several sources', async() => {
    const iri = new Store([ DF.quad(ex('a'), ex('p'), ex('b')) ]);
    const literal = new Store([ DF.quad(ex('c'), ex('p'), DF.literal('d')) ]);
    await expect(querySolutions('SELECT * WHERE { ?x ex:p ?y FILTER(isIRI(?y)) }', [ iri, literal ])).resolves
      .toEqual([ 'x=http://example.org/a y=http://example.org/b' ]);
  });

  it('should not test the term type of a subject that its template generates', async() => {
    const operationTypes = await getPlanOperationTypes('SELECT * WHERE { ?person foaf:name ?name }', mapping);
    expect(operationTypes).not.toContain('filter');
  });

  it('should read the logical source once for a class next to a property of its triples map', async() => {
    const query = 'SELECT * WHERE { ?person a foaf:Person ; foaf:name ?name }';
    const operationTypes = await getPlanOperationTypes(query, mapping);
    expect(operationTypes.filter(type => type === 'mappingsource')).toHaveLength(1);
  });

  it('should read the logical source once for a referencing object map over that logical source', async() => {
    const operationTypes = await getPlanOperationTypes('SELECT * WHERE { ?person ex:hometown ?city }', mapping);
    expect(operationTypes.filter(type => type === 'mappingsource')).toHaveLength(1);
  });

  it('should read the logical source once for a referencing object map that joins it on equal templates', async() => {
    // The join keys are `city {city}` on both sides, which are equal exactly if the cities are
    const operationTypes = await getPlanOperationTypes('SELECT * WHERE { ?person ex:birthplace ?city }', mapping);
    expect(operationTypes.filter(type => type === 'mappingsource')).toHaveLength(1);
  });

  it('should float the bind of a predicate out of a union once its branches that never join are dropped', async() => {
    const query = 'SELECT * WHERE { ?city ?p ?o ; ex:country ?country }';
    const operationTypes = await getPlanOperationTypes(query, mapping);
    expect(operationTypes.slice(0, 3)).toEqual([ 'project', 'extend', 'join' ]);
  });

  it('should bind the term of a VALUES that the patterns of a mapping take, rather than join with it', async() => {
    const query = 'SELECT * WHERE { VALUES ?person { <http://example.org/person/1> } ?person foaf:name ?name }';
    const operationTypes = await getPlanOperationTypes(query, mapping);
    expect(operationTypes).not.toContain('values');
    expect(operationTypes).not.toContain('join');
    await expect(querySolutions(query, [ mapping ])).resolves
      .toEqual([ 'name="Alice"@en person=http://example.org/person/1' ]);
  });

  it('should not unfold the mapping into a recursive path, which is evaluated over the view', async() => {
    const operationTypes = await getPlanOperationTypes('SELECT * WHERE { ?person ex:livesIn+ ?city }', mapping);
    expect(operationTypes).toContain('path');
    expect(operationTypes).not.toContain('mappingsource');
  });

  describe('with a SERVICE clause', () => {
    // The quads of the service are those of Alice, and one that no mapping generates
    const serviceTurtle = `
      <http://example.org/person/1> <http://xmlns.com/foaf/0.1/name> "Alice"@en .
      <http://example.org/person/1> <http://example.org/livesIn> <http://example.org/city/Ghent> .
      <http://example.org/person/9> <http://xmlns.com/foaf/0.1/name> "Nobody"@en .`;
    const createQuery = (service: string): string => `SELECT * WHERE { SERVICE <${service}> { ?s ?p ?o } ?s ?p ?o }`;

    it('should join the quads of the service with those of the mapping', async() => {
      await withServedTurtle(serviceTurtle, async(service) => {
        const expected = await querySolutions(createQuery(service), [ materialized ]);
        expect(expected).toHaveLength(2);
        await expect(querySolutions(createQuery(service), [ mapping ])).resolves.toEqual(expected);
      });
    });

    it.each<[string, (service: string) => string, number]>([
      [ 'that a filter fixes the variable name to', service => `SELECT ?s WHERE {
        VALUES ?service { <${service}> } SERVICE ?service { ?s ex:livesIn ?o } FILTER(sameTerm(?service, <${service}>))
      }`, 1 ],
      [ 'with a variable name, of whose pattern a union branch never joins', service => `SELECT ?s WHERE {
        VALUES (?service ?name) { (<${service}> "Alice"@en) (<${service}> "Nobody"@en) }
        SERVICE ?service { { ?name ex:isNameOf ?s } UNION { ?s foaf:name ?name } }
      }`, 2 ],
    ])('should query the service %s', async(_, getQuery, solutionCount) => {
      await withServedTurtle(serviceTurtle, async(service) => {
        const bindings = await engine
          .queryBindings(`${prefixes}\n${getQuery(service)}`, { sources: [ mapping ], serviceAllowVariableTargets: true });
        await expect(bindings.toArray()).resolves.toHaveLength(solutionCount);
      });
    });

    // A join only binds the name of the service into it where no filter that decides nothing is in the way
    it.each<[string, string, number]>([
      [ 'in a union', `{ { SERVICE ?service { ?s foaf:name ?o } } UNION { ?s ex:livesIn ?o } }
        FILTER(STR(?o) = "Nobody")`, 1 ],
      [ 'next to a union', `SERVICE ?service { ?s ex:livesIn ?o }
        { { ?s foaf:name ?n ; ?p ?o } UNION { ?s ex:knows ?n ; ?p ?o } } FILTER(STRLEN(STR(?n)) > 0)`, 3 ],
      [ 'in an OPTIONAL', `?s foaf:name ?n
        OPTIONAL { SERVICE ?service { ?s ex:livesIn ?o } FILTER(STR(?o) != "a") }`, 3 ],
    ])('should query the service that a variable names %s, below a filter', async(_, where, solutionCount) => {
      await withServedTurtle(serviceTurtle, async(service) => {
        const query = `${prefixes}\nSELECT * WHERE { VALUES ?service { <${service}> } ${where} }`;
        const bindings = await engine
          .queryBindings(query, { sources: [ materialized ], serviceAllowVariableTargets: true });
        await expect(bindings.toArray()).resolves.toHaveLength(solutionCount);
      });
    });

    it('should not query a service that another operand names if variable names are not allowed', async() => {
      let requests = 0;
      await withServer((_request, response) => {
        requests++;
        response.end();
      }, async(service) => {
        const query = `SELECT * WHERE {
          { ?person foaf:name ?name BIND(<${service}> AS ?service) }
          { { SERVICE ?service { ?s ?p ?o } } UNION { ?person ex:livesIn ?service } }
        }`;
        await expect(querySolutions(query, [ mapping ])).rejects.toThrow('not allowed by default');
        expect(requests).toBe(0);
      });
    });

    it('should not unfold the mapping into the patterns of the service', async() => {
      await withServedTurtle(serviceTurtle, async(service) => {
        // The SERVICE clause becomes its pattern, assigned to the service
        const operationTypes = await getPlanOperationTypes(createQuery(service), mapping);
        expect(operationTypes.filter(operationType => operationType === 'pattern')).toHaveLength(1);
        expect(operationTypes).toContain('mappingsource');
      });
    });
  });

  it('should not read local files for a mapping that is no local file', async() => {
    const turtle = readFileSync(mappingPath, 'utf8').replaceAll(
      /rml:source \[ rml:root rml:MappingDirectory ; rml:path "([^"]+)" \]/gu,
      (_, file: string) => `rml:source "${pathToFileURL(path.join(assets, file)).href}"`,
    );
    await withServedTurtle(turtle, async(url) => {
      await expect(querySolutions('SELECT * WHERE { ?s ?p ?o }', [{ type: 'rml', value: url }]))
        .rejects.toThrow('is not allowed within this scope');
    });
  });

  it('should reject a mapping that can not be read', async() => {
    await expect(engine.queryBindings('SELECT * WHERE { ?s ?p ?o }', {
      sources: [{ type: 'rml', value: pathToFileURL(path.join(assets, 'missing.ttl')).href }],
    })).rejects.toThrow('Could not dereference \'file:///');
  });
});
