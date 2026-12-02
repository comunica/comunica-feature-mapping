# Comunica SPARQL RML

[![npm version](https://badge.fury.io/js/%40comunica%2Fquery-sparql-rml.svg)](https://www.npmjs.com/package/@comunica/query-sparql-rml)

A SPARQL query engine that queries [RML](https://w3id.org/rml/portal) mappings as virtual sources:
it answers queries over the quads that a mapping defines over non-RDF data, such as CSV and JSON files, without materializing them.
The patterns of a query are replaced by the operations of the mapping that generate their quads,
so that the query and the mapping are optimized and planned as one.

It is [Comunica SPARQL](https://github.com/comunica/comunica/tree/master/engines/query-sparql)
with one more type of source, which can be combined with all others.
It can also read local files, but a mapping that is no local file itself can not make it do so.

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

The base IRI of the mapping is its URL, unless the context of the source gives another one:
`{ type: 'rml', value: 'https://example.org/mapping.ttl', context: { baseIRI: 'http://example.org/' } }`.
Source paths with `rml:root rml:MappingDirectory` are resolved against the directory of the mapping.

[RML-Core](https://w3id.org/rml/core/spec) is supported as by
[`@comunica/materialize-rml`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/engines/materialize-rml),
with the CSV and JSONPath reference formulations.
Blank nodes of two mappings that are generated from the same value are the same blank node.
