# Static tests of the RML query parse actor

The JSON files are written as those of the static tests of [`@traqula/algebra-rml-alpha`](../../../traqula-algebra-rml-alpha/test/statics), which also have the mappings.

- `valid/<name>.sparql.json` is the SPARQL algebra that `ActorQueryParseRml.translateConstructs` gives for the mapping `valid/<name>.ttl` or `valid/<name>.trig` of that package.
  Only the mappings with such a file are checked: they show a whole mapping as Comunica evaluates it.
  To add one, create the file empty and run the tests with `UPDATE_STATICS=true`.
- `expressions.rml.json` has expressions of the RML algebra by name, and `expressions.sparql.json` what `optimizeExpressions` rewrites each of them into.
  There is one per rewrite of a function, or of a combination of functions.

To write the expected results from the actual ones, run the tests with `UPDATE_STATICS=true`, and review the changes before committing.
