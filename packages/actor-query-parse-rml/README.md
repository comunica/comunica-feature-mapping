# Comunica RML Query Parse Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-query-parse-rml.svg)](https://www.npmjs.com/package/@comunica/actor-query-parse-rml)

A [Query Parse](https://github.com/comunica/comunica/tree/master/packages/bus-query-parse) actor
that parses an [RML](https://w3id.org/rml/portal) mapping in any RDF serialization
into an operation that constructs the quads the mapping generates,
following the [RML algebra](https://arxiv.org/abs/2503.10385).

It handles queries with query format `{ language: 'rml', version: '1.0' }`, as
[`@comunica/materialize-rml`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/engines/materialize-rml) passes them.
The mapping is parsed as Turtle, unless the `KeysQueryParseMapping.mappingMediaType` context entry gives another media type.
Its base IRI is the `KeysInitQuery.baseIRI` context entry, as Comunica sets it for every query.
That entry is also the base IRI of the terms that triples maps without `rml:baseIRI` generate, which is `http://example.org/` without it, as RML-Core says.
Each graph of a mapping with named graphs, such as one in TriG (media type `application/trig`), is read as a mapping of its own.
Following [RML-IO](https://w3id.org/rml/io/spec), relative source paths are resolved against the current working directory by default, against an absolute path given as `rml:root`, or, for `rml:root rml:MappingDirectory`, against the `KeysQueryParseMapping.mappingDirectory` context entry of [`@comunica/utils-mapping`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/utils-mapping).

[RML-Core](https://w3id.org/rml/core/spec) is supported, with the choices that [`@comunica/utils-mapping`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/utils-mapping#the-rml-algebra) lists.
A generated graph `rml:defaultGraph` is the default graph.
A mapping that uses any other property of the RML vocabulary is rejected.
The generated plan uses the functions of
[`@comunica/actor-function-factory-expression-mapping-to-iri`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/actor-function-factory-expression-mapping-to-iri),
[`@comunica/actor-function-factory-expression-mapping-to-langstr`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/actor-function-factory-expression-mapping-to-langstr),
[`@comunica/actor-function-factory-expression-mapping-to-literal`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/actor-function-factory-expression-mapping-to-literal),
[`@comunica/actor-function-factory-term-internal-blank-node`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/actor-function-factory-term-internal-blank-node) and
[`@comunica/actor-function-factory-term-mapping-iri-safe`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/actor-function-factory-term-mapping-iri-safe).

`RmlMappingTranslator` of [`@comunica/utils-mapping`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/utils-mapping#the-translation-of-rml-mappings) gives the constructs of the mapping,
and `identifyMappingSources` of [`@comunica/actor-query-source-identify-logical-source`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/actor-query-source-identify-logical-source) identifies their logical sources as query sources.
This actor combines the constructs into a distinct union, which Comunica evaluates although SPARQL has no union of quads.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-query-parse-rml
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-query-parse-rml/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:query-parse/actors#rml",
      "@type": "ActorQueryParseRml",
      "mediatorRdfParse": { "@id": "urn:comunica:default:rdf-parse/mediators#parse" },
      "mediatorQuerySourceIdentify": { "@id": "urn:comunica:default:query-source-identify/mediators#main" }
    }
  ]
}
```

### Config Parameters

* `mediatorRdfParse`: A mediator over the [RDF Parse bus](https://github.com/comunica/comunica/tree/master/packages/bus-rdf-parse).
* `mediatorQuerySourceIdentify`: A mediator over the [Query Source Identify bus](https://github.com/comunica/comunica/tree/master/packages/bus-query-source-identify).
