# Static tests of the translation of RML mappings

Each mapping is a Turtle file, or a TriG file if it uses named graphs.
It is parsed in the media type of its extension, and translated with base IRI `http://base.org/` and mapping directory `file:///mappings`.

- `valid/<name>.ttl` or `valid/<name>.trig` translates into the RML algebra of `valid/<name>.rml.json`, which lowers into the SPARQL algebra of `valid/<name>.lowered.json`.
- `invalid/<name>.ttl` or `invalid/<name>.trig` is rejected with the error message of `invalid/<name>.txt`.
- `lowering/<name>.rml.json` is RML algebra that no mapping translates into, which lowers into `lowering/<name>.lowered.json`.

The JSON files have their RDF terms in the string form of [rdf-string](https://github.com/rubensworks/rdf-string.js).
An extend expression of the RML algebra is written as an RDF term, `{ "attribute": … }` or `{ "function": …, "args": [ … ] }`:

```json
{ "function": "toIRI", "args": [ { "attribute": "a0" }, "\"http://base.org/\"" ] }
```

To write the expected results from the actual ones, run the tests with `UPDATE_STATICS=true`, and review the changes before committing.

The tests of [`@comunica/actor-query-parse-rml`](../../../actor-query-parse-rml/test/statics) go on from these mappings and this RML algebra, with the helpers of [`staticsUtil.ts`](../staticsUtil.ts).
