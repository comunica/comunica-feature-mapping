# Comunica Materialize RML

[![npm version](https://badge.fury.io/js/%40comunica%2Fmaterialize-rml.svg)](https://www.npmjs.com/package/@comunica/materialize-rml)

A standalone engine that materializes [RML](https://w3id.org/rml/portal) mappings:
it generates the RDF quads that a mapping defines over data such as CSV and JSON files or SPARQL endpoints.
The mapping is translated into the [RML algebra](https://arxiv.org/abs/2503.10385), and that into SPARQL algebra with one extra operation, which reads a logical source.
The actors that evaluate SPARQL queries evaluate that plan.

This module is part of the [Comunica framework](https://github.com/comunica/comunica).

## Install

```bash
$ yarn add @comunica/materialize-rml
```

## Usage

```typescript
import { RmlEngine } from '@comunica/materialize-rml';

const quads = await new RmlEngine().materialize(mappingInTurtle, {
  baseIRI: 'http://example.org/',
  mappingDirectory: 'file:///path/to/mappings/',
  mappingMediaType: 'text/turtle',
});
quads.on('data', quad => console.log(quad));
```

`materialize` returns a stream of [RDF/JS](https://rdf.js.org/) quads without duplicates.
For example, take this mapping, and a file `people.csv` in the current working directory:

```turtle
@prefix rml: <http://w3id.org/rml/> .
@prefix ex: <http://example.org/> .

ex:PersonMap rml:logicalSource [ rml:source "people.csv" ] ;
  rml:subjectMap [ rml:template "http://example.org/person/{id}" ] ;
  rml:predicateObjectMap [ rml:predicate ex:name ; rml:objectMap [ rml:reference "name" ] ] .
```

```csv
id,name
1,Alice
2,Bob
```

The stream then has these quads:

```turtle
<http://example.org/person/1> <http://example.org/name> "Alice" .
<http://example.org/person/2> <http://example.org/name> "Bob" .
```

The options are all optional:

* `baseIRI`: The IRI that is prepended to generated relative IRIs, for triples maps without `rml:baseIRI`.
  It is `http://example.org/` by default.
  RML does not resolve against it, so it should end in a slash.
  It is also the base IRI of the mapping document.
* `mappingDirectory`: The IRI of the directory that source paths with `rml:root rml:MappingDirectory` are resolved against.
  Without it, those paths are relative to the current working directory,
  like the other relative paths, including the shortcut `rml:source "people.csv"`.
* `mappingMediaType`: The RDF media type of the mapping, which is `text/turtle` by default.
* `context`: Additional context entries, such as a logger.

Sources are local files or HTTP URLs, in CSV (the default) or JSON with JSONPath.
With a SPARQL results format as reference formulation, the `rml:iterator` is a SPARQL query over an RDF document or a SPARQL endpoint (`sd:Service`),
which the mapping unfolds into, so that an endpoint gets the query with the references of the mapping in a single request.
A local mapping can thus make the engine read any local file, so only materialize the mappings that you trust.

## Conformance

[RML-Core](https://w3id.org/rml/core/spec) is supported, with the choices that
[`@traqula/algebra-rml-alpha`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/traqula-algebra-rml-alpha#the-rml-algebra) lists.
A mapping that uses any other property of the RML vocabulary is rejected.
`yarn run spec` in this package runs the [RML-Core test cases](https://github.com/kg-construct/rml-core/tree/main/test-cases),
and RMLSTC0003 of the [RML-IO test cases](https://github.com/kg-construct/rml-io/tree/main/test-cases), a SPARQL query over an RDF document.
That one is taken from before RML-IO expected `xsd:integer` literals in it, which its input and SPARQL CSV results do not have.
