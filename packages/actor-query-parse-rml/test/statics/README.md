# Static tests of the RML parser

Each mapping is a Turtle file, or a TriG file if it uses named graphs, parsed in the media type of its extension and translated with base IRI `http://base.org/` and mapping directory `file:///mappings`.

- `valid/<name>.ttl` or `valid/<name>.trig` translates into the RML algebra of `valid/<name>.rml.json`, which lowers into the SPARQL algebra of `valid/<name>.sparql.json`, with their RDF terms in the string form of [rdf-string](https://github.com/rubensworks/rdf-string.js). The extend expressions of the RML algebra are written as an RDF term, `{ "attribute": … }` or `{ "function": …, "args": [ … ] }`.
- `invalid/<name>.ttl` or `invalid/<name>.trig` is rejected with the error message of `invalid/<name>.txt`.

The RML algebra expressions of `lowering` test the lowering into the SPARQL algebra on its own, for expressions that no mapping translates into:

- `lowering/valid/<name>.rml.json` lowers into the SPARQL algebra of `lowering/valid/<name>.sparql.json`.
- `lowering/invalid/<name>.rml.json` is rejected with the error message of `lowering/invalid/<name>.txt`.

To write the expected results from the actual ones, run the tests with `UPDATE_STATICS=true`, and review the changes before committing.
