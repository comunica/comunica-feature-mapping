// The engine that rdf-test-suite runs the SPARQL test suites of W3C on, over RDF/JS sources.
// It shows that queries without mappings are answered as by Comunica SPARQL.
const { KeysInitQuery } = require('@comunica/context-entries');
const { ActionContext } = require('@comunica/core');
const arrayifyStream = require('arrayify-stream').default;
const { RdfStore } = require('rdf-stores');
const RdfTestSuite = require('rdf-test-suite');
const { QueryEngine } = require('..');

const engine = new QueryEngine();

/**
 * Create a store with the data of a test.
 * @param {import('@rdfjs/types').Quad[]} data The quads of the test.
 * @return {RdfStore} The store.
 */
function createStore(data) {
  const store = RdfStore.createDefault(true);
  for (const quad of data) {
    store.addQuad(quad);
  }
  return store;
}

module.exports = {
  parse(query, options) {
    return engine.actorInitQuery.mediatorQueryProcess.bus.actors[0].parse(
      query,
      new ActionContext({ [KeysInitQuery.baseIRI.name]: options.baseIRI }),
    );
  },
  async query(data, queryString, options) {
    const result = await engine.query(queryString, {
      baseIRI: options.baseIRI,
      sources: [{ type: 'rdfjs', value: createStore(data) }],
      // How a test wants terms to be compared
      nonLexicalComparison: options.nonLexicalComparison,
      fullTermComparison: options.fullTermComparison,
    });

    if (result.resultType === 'boolean') {
      return new RdfTestSuite.QueryResultBoolean(await result.execute());
    }
    if (result.resultType === 'quads') {
      return new RdfTestSuite.QueryResultQuads(await arrayifyStream(await result.execute()));
    }
    return new RdfTestSuite.QueryResultBindings(
      (await result.metadata()).variables.map(variable => `?${variable.value}`),
      (await arrayifyStream(await result.execute()))
        .map(bindings => Object.fromEntries([ ...bindings ].map(([ key, value ]) => [ `?${key.value}`, value ]))),
      options.checkOrder,
    );
  },
  async update(data, queryString, options) {
    const store = createStore(data);
    const result = await engine.query(queryString, {
      baseIRI: options.baseIRI,
      sources: [{ type: 'rdfjs', value: store }],
      destination: store,
    });
    await result.execute();
    return store.getQuads();
  },
};
