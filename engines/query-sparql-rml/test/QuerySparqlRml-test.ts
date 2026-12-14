import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { IQuerySourceUnidentifiedRml } from '@comunica/actor-query-source-identify-rml';
import type { QuerySourceUnidentified } from '@comunica/types';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { MappingAlgebraFactory } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { Store } from 'n3';
import { DataFactory } from 'rdf-data-factory';
import { termToString } from 'rdf-string';
import { RmlEngine } from '../../materialize-rml/lib/RmlEngine';
import { withSparqlEndpoint } from '../../materialize-rml/test/withSparqlEndpoint';
import { QueryEngine } from '../lib/QueryEngine';

const DF = new DataFactory();
// The mapping of the materialization engine, over two CSV files
const assets = path.join(__dirname, '../../materialize-rml/test/assets');
const mappingPath = path.join(assets, 'mapping.ttl');
const mapping: QuerySourceUnidentified = { type: 'rml', value: pathToFileURL(mappingPath).href };
const prefixes = `
PREFIX ex: <http://example.org/>
PREFIX foaf: <http://xmlns.com/foaf/0.1/>`;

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
   * Serve a Turtle document over HTTP while a test runs.
   * @param turtle The document.
   * @param test The test, which gets the URL of the document.
   */
  async function withServedTurtle(turtle: string, test: (url: string) => Promise<void>): Promise<void> {
    const server = createServer((_, response) => {
      response.setHeader('content-type', 'text/turtle');
      response.end(turtle);
    });
    await new Promise<void>(resolve => server.listen(0, resolve));
    try {
      await test(`http://localhost:${(<AddressInfo> server.address()).port}/`);
    } finally {
      server.close();
    }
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

  it.each<[string, string, { unionDefaultGraph?: boolean; isEmpty?: boolean }?]>([
    [ 'a single pattern', 'SELECT * WHERE { ?person foaf:name ?name }' ],
    [ 'a pattern of only variables', 'SELECT * WHERE { ?s ?p ?o }' ],
    [ 'a subject', 'SELECT * WHERE { <http://example.org/person/1> ?p ?o }' ],
    [ 'a join over a referencing object map', `
      SELECT ?name ?country WHERE { ?person foaf:name ?name ; ex:livesIn ?city . ?city ex:country ?country }` ],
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
    [ 'an aggregate', 'SELECT ?p (COUNT(*) AS ?count) WHERE { ?s ?p ?o } GROUP BY ?p' ],
    [ 'a quad that several records generate', 'SELECT * WHERE { ?city ex:country "Belgium" . ?s a foaf:Person }' ],
    [ 'a property path', 'SELECT * WHERE { ?person ex:livesIn+/ex:country ?country }' ],
    [ 'a blank node of a pattern and a property path', `
      SELECT * WHERE { GRAPH ex:addresses { ?person ex:address ?address . ?other ex:address+ ?address } }` ],
    [ 'the union of all graphs as default graph', 'SELECT * WHERE { ?person ex:address ?address }', {
      unionDefaultGraph: true,
    }],
  ])('should answer %s like over the materialized quads', async(_, query, { unionDefaultGraph, isEmpty } = {}) => {
    const expected = await querySolutions(query, [ materialized ], unionDefaultGraph);
    expect(expected.length === 0).toBe(isEmpty === true);
    await expect(querySolutions(query, [ mapping ], unionDefaultGraph)).resolves.toEqual(expected);
  });

  // TODO: the dataset clauses wait for Comunica to apply them before it optimizes, instead of when it evaluates
  // them, see https://github.com/comunica/comunica/issues/1643. The EXISTS waits for Comunica to keep the BIND of
  // a variable that the solution of the EXISTS already binds.
  // eslint-disable-next-line jest/no-disabled-tests
  it.skip.each([
    [ 'a default graph of a dataset clause', 'SELECT * FROM ex:addresses WHERE { ?person ex:address ?address }' ],
    [ 'a named graph of a dataset clause', `
      SELECT * FROM NAMED ex:addresses FROM NAMED ex:other WHERE { GRAPH ?graph { ?person ?predicate ?object } }` ],
    [ 'a filter on patterns that do not exist', `
      SELECT * WHERE { ?person foaf:name ?name FILTER NOT EXISTS { ?person ex:livesIn ?city } }` ],
  ])('should answer %s like over the materialized quads', async(_, query) => {
    const expected = await querySolutions(query, [ materialized ]);
    expect(expected.length).toBeGreaterThan(0);
    await expect(querySolutions(query, [ mapping ])).resolves.toEqual(expected);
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
    const ex = (localName: string): RDF.NamedNode => DF.namedNode(`http://example.org/${localName}`);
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

    it('should not unfold the mapping into the patterns of the service', async() => {
      await withServedTurtle(serviceTurtle, async(service) => {
        // The SERVICE clause becomes its pattern, assigned to the service
        const operationTypes = await getPlanOperationTypes(createQuery(service), mapping);
        expect(operationTypes.filter(operationType => operationType === 'pattern')).toHaveLength(1);
        expect(operationTypes).toContain('mappingsource');
      });
    });
  });

  describe('over a mapping of a SPARQL endpoint', () => {
    const knows = DF.namedNode('http://example.org/knows');
    const people = [ 1, 2, 3 ].map(id => DF.namedNode(`http://example.org/person/${id}`));
    const quads = [ DF.quad(people[0], knows, people[1]), DF.quad(people[1], knows, people[2]) ];

    /**
     * Answer a query over the mapping of who knows whom at an endpoint.
     * @param query The query.
     * @return The solutions, and the queries that the endpoint got.
     */
    async function queryEndpointMapping(query: string): Promise<{ solutions: string[]; queries: unknown[] }> {
      let solutions: string[] = [];
      const queries = await withSparqlEndpoint(quads, async(endpoint) => {
        await withServedTurtle(`
@prefix rml: <http://w3id.org/rml/> .
@prefix sd: <http://www.w3.org/ns/sparql-service-description#> .
<http://example.org/KnowsMap> rml:logicalSource [
    rml:source [ a sd:Service ; sd:endpoint <${endpoint}> ] ;
    rml:iterator "SELECT ?a ?b WHERE { ?a <http://example.org/knows> ?b }"
  ] ;
  rml:subjectMap [ rml:reference "a.value" ] ;
  rml:predicateObjectMap [
    rml:predicate <http://xmlns.com/foaf/0.1/knows> ;
    rml:objectMap [ rml:reference "b.value" ; rml:termType rml:IRI ]
  ] .`, async(url) => {
          solutions = await querySolutions(query, [{ type: 'rml', value: url }]);
        });
      });
      return { solutions, queries };
    }

    it('should send the endpoint the query of the logical source in a single request', async() => {
      const { solutions, queries } = await queryEndpointMapping('SELECT * WHERE { ?a foaf:knows ?b }');
      expect(solutions).toEqual([
        'a=http://example.org/person/1 b=http://example.org/person/2',
        'a=http://example.org/person/2 b=http://example.org/person/3',
      ]);
      expect(queries).toEqual([ expect.stringContaining('?a <http://example.org/knows> ?b') ]);
    });

    it('should evaluate a recursive path, which is not unfolded while optimizing', async() => {
      const { solutions } = await queryEndpointMapping('SELECT * WHERE { ?a foaf:knows+ ?b }');
      expect(solutions).toEqual([
        'a=http://example.org/person/1 b=http://example.org/person/2',
        'a=http://example.org/person/1 b=http://example.org/person/3',
        'a=http://example.org/person/2 b=http://example.org/person/3',
      ]);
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

  it('should not query local files for a mapping that is no local file', async() => {
    const turtle = `
@prefix rml: <http://w3id.org/rml/> .
@prefix formats: <http://www.w3.org/ns/formats/> .
<http://example.org/PersonMap> rml:logicalSource [
    rml:source "${pathToFileURL(path.join(assets, 'people.ttl')).href}" ;
    rml:referenceFormulation formats:SPARQL_Results_JSON ;
    rml:iterator "SELECT ?person WHERE { ?person ?p ?o }"
  ] ;
  rml:subjectMap [ rml:reference "person.value" ] ;
  rml:predicateObjectMap [ rml:predicate <http://example.org/a> ; rml:object <http://example.org/b> ] .`;
    await withServedTurtle(turtle, async(url) => {
      await expect(querySolutions('SELECT * WHERE { ?s ?p ?o }', [{ type: 'rml', value: url }]))
        .rejects.toThrow('is not allowed within this scope');
    });
  });

  it('should reject a logical source of a source type that no actor supports, without reading it', async() => {
    // The RML parser only gives documents and SPARQL endpoints, unlike other producers of SOURCE operations
    const variable = DF.variable('id');
    const requests = await withSparqlEndpoint([], async(url) => {
      const mappingSource = new MappingAlgebraFactory().createMappingSource(
        { sourceType: 'database', sourceUrl: url, referenceFormulation: 'http://w3id.org/rml/CSV' },
        [{ variable, reference: 'id' }],
      );
      const query = new AlgebraFactory(DF).createProject(mappingSource, [ variable ]);
      await expect(engine.queryBindings(query, { sources: []}))
        .rejects.toThrow('Identifying a logical source failed: no configured actor supports source type database ' +
          'with reference formulation http://w3id.org/rml/CSV');
    });
    expect(requests).toEqual([]);
  });

  it('should reject a mapping that can not be read', async() => {
    await expect(engine.queryBindings('SELECT * WHERE { ?s ?p ?o }', {
      sources: [{ type: 'rml', value: pathToFileURL(path.join(assets, 'missing.ttl')).href }],
    })).rejects.toThrow('Could not dereference \'file:///');
  });
});
