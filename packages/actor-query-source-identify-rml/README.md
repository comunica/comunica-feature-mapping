# Comunica RML Query Source Identify Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-query-source-identify-rml.svg)](https://www.npmjs.com/package/@comunica/actor-query-source-identify-rml)

A [Query Source Identify](https://github.com/comunica/comunica/tree/master/packages/bus-query-source-identify) actor
that identifies an [RML](https://w3id.org/rml/portal) mapping as a view with the quads that the mapping generates.
The quads are not materialized: a quad pattern over the view is unfolded into the operations of the mapping
that generate the matching quads, over the logical sources of the mapping.

It handles the query sources of type `rml`, with the URL of a mapping as value: `{ type: 'rml', value: 'https://example.org/mapping.ttl' }`.
The mapping is fetched as any RDF document, with the context of the source, and translated by
[`@comunica/utils-mapping`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/utils-mapping#the-translation-of-rml-mappings).
The directory of its URL is its mapping directory.
`IQuerySourceUnidentifiedRml` has the optional entries of such a source: its `baseIRI`, which generated relative IRIs follow
and which is `http://example.org/` by default, as in RML-Core, and its `blankNodeScope`, which is its URL by default.

Patterns are unfolded while optimizing by
[`@comunica/actor-optimize-query-operation-unfold-view-sources`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/actor-optimize-query-operation-unfold-view-sources),
and otherwise when they are evaluated, such as the patterns of recursive property paths.
Non-recursive paths become patterns before that, in engines with `@comunica/actor-optimize-query-operation-path-to-patterns`.
A blank node is identified by its scope and the value it is generated from, so it needs no skolemization.
A mapping that is a local file is trusted: its logical sources are read with the context of its source, such as credentials, and can be local files.
The logical sources of any other mapping can not be local files, and only those of the origin of the mapping are read with that context.
A pattern over the default graph also matches the quads of named graphs if the context sets `unionDefaultGraph`.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-query-source-identify-rml
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-query-source-identify-rml/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:query-source-identify/actors#rml",
      "@type": "ActorQuerySourceIdentifyRml",
      "mediatorDereferenceRdf": { "@id": "urn:comunica:default:dereference-rdf/mediators#main" },
      "mediatorQuerySourceIdentify": { "@id": "urn:comunica:default:query-source-identify/mediators#main" },
      "mediatorQueryOperation": { "@id": "urn:comunica:default:query-operation/mediators#main" },
      "beforeActors": { "@id": "urn:comunica:default:query-source-identify/actors#hypermedia" }
    }
  ]
}
```

### Config Parameters

* `mediatorDereferenceRdf`: A mediator over the [Dereference RDF bus](https://github.com/comunica/comunica/tree/master/packages/bus-dereference-rdf).
* `mediatorQuerySourceIdentify`: A mediator over the [Query Source Identify bus](https://github.com/comunica/comunica/tree/master/packages/bus-query-source-identify).
* `mediatorQueryOperation`: A mediator over the [Query Operation bus](https://github.com/comunica/comunica/tree/master/packages/bus-query-operation).
* `beforeActors`: The hypermedia actor accepts any URL, so this actor must come before it.
