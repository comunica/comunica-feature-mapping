// The engine that the RML test cases run on: it queries the quads of a mapping as a virtual source.
const { pathToFileURL } = require('node:url');
const { DataFactory } = require('rdf-data-factory');
const { QueryEngine } = require('..');

const DF = new DataFactory();
const engine = new QueryEngine();
// A CONSTRUCT only generates triples, so the named graphs are selected as well
const ALL_QUADS_QUERY = 'SELECT DISTINCT * WHERE { { ?s ?p ?o } UNION { GRAPH ?g { ?s ?p ?o } } }';

module.exports = {
  /**
   * Query all quads of a mapping.
   * @param {string} mappingPath The path of the mapping, whose directory holds its sources.
   * @param {string} baseIRI The IRI that generated relative IRIs follow.
   * @return {Promise<import('@rdfjs/types').Quad[]>} The quads of the mapping.
   */
  async generateQuads(mappingPath, baseIRI) {
    const bindingsStream = await engine.queryBindings(ALL_QUADS_QUERY, {
      sources: [{ type: 'rml', value: pathToFileURL(mappingPath).href, baseIRI }],
    });
    return (await bindingsStream.toArray()).map(bindings => DF.quad(
      bindings.get('s'),
      bindings.get('p'),
      bindings.get('o'),
      bindings.get('g') ?? DF.defaultGraph(),
    ));
  },
};
