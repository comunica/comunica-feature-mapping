// The engine that spec/rml-test-cases.js runs the RML test cases on.
const { readFileSync } = require('node:fs');
const { RmlEngine } = require('..');

const engine = new RmlEngine();

module.exports = {
  /**
   * Materialize the quads of a mapping.
   * @param {string} mappingUrl The file URL of the mapping, whose directory holds its sources.
   * @param {string} baseIRI The IRI that generated relative IRIs follow.
   * @return {Promise<import('@rdfjs/types').Quad[]>} The quads of the mapping.
   */
  async generateQuads(mappingUrl, baseIRI) {
    const quads = await engine.materialize(readFileSync(new URL(mappingUrl), 'utf8'), {
      baseIRI,
      mappingDirectory: new URL('.', mappingUrl).href,
    });
    return quads.toArray();
  },
};
