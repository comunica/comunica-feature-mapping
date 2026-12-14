# Static tests of the RML query parse actor

The files are written as those of the static tests of [`@traqula/algebra-rml-alpha`](../../../traqula-algebra-rml-alpha/test/statics), which also have the mappings.

- `valid/<name>.sparql` has the queries that [`toSparqlWithMappingSources`](../../../traqula-algebra-rml-alpha/lib/toSparqlAlgebra/toSparqlWithMappingSources.ts) generates from the SPARQL algebra that `ActorQueryParseRml.translateConstructs` gives for the mapping `valid/<name>.ttl` or `valid/<name>.trig` of that package.
  Only the mappings with such a file are checked: they show a whole mapping as Comunica evaluates it.
  To add one, create the file empty and run the tests with `UPDATE_STATICS=true`.
- `expressions.rml.json` has expressions of the RML algebra by name, and `expressions.sparql.json` what `optimizeExpressions` rewrites each of them into.
  There is one per rewrite of a function, or of a combination of functions.
  An expression of the SPARQL algebra in it is a term, or else written in full, with its type and subtype.

To write the expected results from the actual ones, run the tests with `UPDATE_STATICS=true`, and review the changes before committing.
