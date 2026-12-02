# Comunica SPARQL RML

[![npm version](https://badge.fury.io/js/%40comunica%2Fquery-sparql-rml.svg)](https://www.npmjs.com/package/@comunica/query-sparql-rml)

A SPARQL query engine that queries [RML](https://w3id.org/rml/portal) mappings as virtual sources:
it answers queries over the quads that a mapping defines over non-RDF data, such as CSV and JSON files, without materializing them.
The patterns of a query are replaced by the operations of the mapping that generate their quads,
so that the query and the mapping are optimized and planned as one.

It is [Comunica SPARQL](https://github.com/comunica/comunica/tree/master/engines/query-sparql)
with one more type of source, which can be combined with all others.
It can also read local files, but a mapping that is fetched over HTTP can not make it do so.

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

A mapping source has two optional entries:

* `baseIRI`: The IRI to resolve generated relative IRIs against, which is the URL of the mapping by default.
* `asVirtualBag`: If `true`, a quad is matched once per record that generates it, instead of once.
  This saves removing duplicates, which keeps all solutions of a pattern in memory.

```typescript
{ type: 'rml', value: 'https://example.org/mapping.ttl', baseIRI: 'http://example.org/', asVirtualBag: true }
```

Source paths with `rml:root rml:MappingDirectory` are resolved against the directory of the URL of the mapping.

[RML-Core](https://w3id.org/rml/core/spec) is supported as by
[`@comunica/materialize-rml`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/engines/materialize-rml),
with the CSV and JSONPath reference formulations.
Blank nodes of two mappings that are generated from the same value are the same blank node.

Two defects of Comunica give wrong answers, until they are fixed there:

* An `EXISTS` or `NOT EXISTS` over the quads of a mapping can hold for solutions that it should not hold for.
* One engine takes the entries above from the first query that uses a mapping, for all later queries.
