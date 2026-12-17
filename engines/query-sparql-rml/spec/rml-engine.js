// The engine that spec/rml-test-cases.js runs the RML test cases on.
const { DataFactory } = require('rdf-data-factory');
const { QueryEngine } = require('..');

const DF = new DataFactory();
const engine = new QueryEngine();
// A CONSTRUCT only generates triples, so the named graphs are selected as well
const ALL_QUADS_QUERY = 'SELECT * WHERE { { ?s ?p ?o } UNION { GRAPH ?g { ?s ?p ?o } } }';

module.exports = {
  /**
   * Query the quads of a mapping as a virtual source.
   * @param {string} mappingUrl The URL of the mapping, whose directory holds its sources.
   * @param {string} baseIRI The IRI that generated relative IRIs follow.
   * @return {Promise<import('@rdfjs/types').Quad[]>} The quads of the mapping.
   */
  async generateQuads(mappingUrl, baseIRI) {
    const bindingsStream = await engine.queryBindings(ALL_QUADS_QUERY, {
      sources: [{ type: 'rml', value: mappingUrl, baseIRI }],
    });
    return (await bindingsStream.toArray()).map(bindings => DF.quad(
      bindings.get('s'),
      bindings.get('p'),
      bindings.get('o'),
      bindings.get('g') ?? DF.defaultGraph(),
    ));
  },
};
