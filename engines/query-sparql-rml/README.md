# Comunica SPARQL RML

[![npm version](https://badge.fury.io/js/%40comunica%2Fquery-sparql-rml.svg)](https://www.npmjs.com/package/@comunica/query-sparql-rml)

A SPARQL query engine that queries [RML](https://w3id.org/rml/portal) mappings as virtual sources:
it answers queries over the quads that a mapping defines over non-RDF data, such as CSV and JSON files, without materializing more than what a query reads repeatedly.
The patterns of a query are replaced by the operations of the mapping that generate their quads,
so that the query and the mapping are optimized and planned as one.
A mapping that fails the query on a record, as one that generates an invalid IRI or an ill-typed literal does,
may thus not fail a query whose optimized plan never generates that term, such as one that filters on another value.
It does fail a query with a recursive path or an `EXISTS` that reads such a term, as all quads for these are generated first.

It is [Comunica SPARQL](https://github.com/comunica/comunica/tree/master/engines/query-sparql)
with one more type of source, which can be combined with all others.
It can also read local files.
A mapping that is not a local file itself can not make the engine read local files,
and the context of its source, such as credentials, only goes to the logical sources on its own origin
([details](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-query-source-identify-rml)).

This module is part of the [Comunica framework](https://github.com/comunica/comunica).

## Install

```bash
$ yarn add @comunica/query-sparql-rml
```

## Usage

```typescript
import { QueryEngine } from '@comunica/query-sparql-rml';

const bindingsStream = await new QueryEngine().queryBindings(`
  SELECT ?person ?name WHERE {
    ?person <http://xmlns.com/foaf/0.1/name> ?name.
  } LIMIT 100`, {
  sources: [
    { type: 'rml', value: 'https://example.org/mapping.ttl' },
    'https://fragments.dbpedia.org/2015/en',
  ],
});
bindingsStream.on('data', bindings => console.log(bindings.toString()));
```

A source of type `rml` has the URL or path of a mapping as value, and two optional entries:

* `baseIRI`: The IRI that is prepended to generated relative IRIs, for triples maps without `rml:baseIRI`.
  It is `http://example.org/` by default, even if the query has a base IRI.
* `blankNodeScope`: The scope of the generated blank nodes, which is the URL of the mapping by default.
  Mappings with the same scope generate the same blank node for the same value.

```typescript
{ type: 'rml', value: 'https://example.org/mapping.ttl', baseIRI: 'http://example.org/' }
```

Source paths with `rml:root rml:MappingDirectory` are resolved against the directory of the URL of the mapping.

### Command line

`comunica-sparql-rml` evaluates a query, and `comunica-sparql-rml-http` starts a SPARQL endpoint,
with the options of [Comunica SPARQL](https://comunica.dev/docs/query/getting_started/query_cli/).
A source of type `rml` is written as `rml@` followed by the mapping:

```bash
$ comunica-sparql-rml rml@mapping.ttl "SELECT * WHERE { ?s ?p ?o } LIMIT 100"
$ comunica-sparql-rml-http rml@mapping.ttl -p 3000
```

## Conformance

[RML-Core](https://w3id.org/rml/core/spec) is supported as by
[`@comunica/materialize-rml`](https://github.com/comunica/comunica-feature-mapping/tree/main/engines/materialize-rml),
with the CSV and JSONPath reference formulations.
`yarn run spec` in this package runs the [RML-Core test cases](https://github.com/kg-construct/rml-core/tree/main/test-cases)
and the [SPARQL test suites](https://w3c.github.io/rdf-tests/sparql/).
