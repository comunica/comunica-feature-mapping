# Static tests of the RML query parse actor

The mappings and the RML algebra of these tests are the static tests of [`@traqula/algebra-rml-alpha`](../../../traqula-algebra-rml-alpha/test/statics), which have their translation and lowering.
This directory has what Comunica makes of them, with the RDF terms in the string form of [rdf-string](https://github.com/rubensworks/rdf-string.js):

- `valid/<name>.sparql.json` is the SPARQL algebra that `ActorQueryParseRml.translateConstructs` gives for the mapping `valid/<name>.ttl` or `valid/<name>.trig` of that package.
- `lowering/<name>.sparql.json` is the SPARQL algebra that `optimizeExpressions` gives for the lowered RML algebra `lowering/<name>.rml.json` of that package.

To write the expected results from the actual ones, run the tests with `UPDATE_STATICS=true`, and review the changes before committing.
