# Static tests of the translation of RML mappings

Each mapping is a Turtle file, or a TriG file if it uses named graphs.
It is parsed in the media type of its extension, and translated with base IRI `http://base.org/` and mapping directory `file:///mappings`.

- `valid/<name>.ttl` or `valid/<name>.trig` translates into the RML algebra of `valid/<name>.rml.json`, which lowers into the SPARQL algebra of `valid/<name>.lowered.json`, if that file exists.
- `invalid/<name>.ttl` or `invalid/<name>.trig` is rejected with the error message of `invalid/<name>.txt`.
- `lowering/<name>.rml.json` is RML algebra that no mapping translates into, which lowers into `lowering/<name>.lowered.json`.

A static test only checks the steps that it has an expected result for.
Each one is there for a behaviour, rule or error that no other test checks, or for code that no other test covers.
Lowering is one rule per operator, so few mappings need a `.lowered.json`. To add one, create it empty and run the tests with `UPDATE_STATICS=true`.
An invalid mapping is there for one validation rule, or one part of what a rule checks.

The JSON files are compact, to keep them readable:

- An RDF term is in the string form of [rdf-string](https://github.com/rubensworks/rdf-string.js), also as an expression.
- An expression of the RML algebra is a term, `{ "attribute": … }` or `{ "function": …, "args": [ … ] }`.
- An expression of the SPARQL algebra is a term, `{ "name": …, "args": [ … ] }` for a function with an IRI, or `{ "operator": …, "args": [ … ] }`.
- A quad pattern, as in the template of a construct, is its terms: `"?subject ?predicate ?object ?graph"`, without the graph in the default graph.

```json
{ "function": "toIRI", "args": [ { "attribute": "a0" }, "\"http://base.org/\"" ] }
```

To write the expected results from the actual ones, run the tests with `UPDATE_STATICS=true`, and review the changes before committing.

The tests of [`@comunica/actor-query-parse-rml`](../../../actor-query-parse-rml/test/statics) go on from these mappings, with the helpers of [`staticsUtil.ts`](../staticsUtil.ts).
