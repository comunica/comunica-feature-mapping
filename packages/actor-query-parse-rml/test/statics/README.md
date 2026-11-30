# Static tests of the RML parser

Each mapping is a Turtle file, or a TriG file (`.trig`) if it uses named graphs, translated with base IRI `http://base.org/` and mapping directory `file:///mappings`.

- `valid/<name>.ttl` translates into the algebra of `valid/<name>.json`, with its RDF terms in the string form of [rdf-string](https://github.com/rubensworks/rdf-string.js).
- `invalid/<name>.ttl` is rejected with the error message of `invalid/<name>.txt`.

To write the expected results from the actual ones, run the tests with `UPDATE_STATICS=true`, and review the changes before committing.
