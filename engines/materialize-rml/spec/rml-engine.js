// The engine that the RML test cases run on: it materializes the quads of a mapping.
const { readFileSync } = require('node:fs');
const { pathToFileURL } = require('node:url');
const { RmlEngine } = require('..');

const engine = new RmlEngine();

module.exports = {
  /**
   * Materialize the quads of a mapping.
   * @param {string} mappingPath The path of the mapping, whose directory holds its sources.
   * @param {string} baseIRI The IRI that generated relative IRIs follow.
   * @return {Promise<import('@rdfjs/types').Quad[]>} The quads of the mapping.
   */
  async generateQuads(mappingPath, baseIRI) {
    const quads = await engine.materialize(readFileSync(mappingPath, 'utf8'), {
      baseIRI,
      mappingDirectory: new URL('.', pathToFileURL(mappingPath)).href,
    });
    return quads.toArray();
  },
};
