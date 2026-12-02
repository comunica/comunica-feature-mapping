# Comunica RML Query Source Identify Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-query-source-identify-rml.svg)](https://www.npmjs.com/package/@comunica/actor-query-source-identify-rml)

A [Query Source Identify](https://github.com/comunica/comunica/tree/master/packages/bus-query-source-identify) actor
that identifies an [RML](https://w3id.org/rml/portal) mapping as a view with the quads that the mapping generates.
The quads are not materialized: a quad pattern over the view is unfolded into the operations of the mapping
that generate the matching quads, over the logical sources of the mapping.

It handles the query sources of type `rml`, with the URL of a mapping as value: `{ type: 'rml', value: 'https://example.org/mapping.ttl' }`.
The context of the source can set the `baseIRI` of the mapping, and the entries of `KeysQueryParseMapping`
of [`@comunica/utils-mapping`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/utils-mapping), which default to the directory and media type of the mapping.

Patterns are unfolded while optimizing by
[`@comunica/actor-optimize-query-operation-unfold-view-sources`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/actor-optimize-query-operation-unfold-view-sources),
and otherwise when they are evaluated, such as the patterns of property paths.
Blank nodes are identified by the values they are generated from, so those of two mappings are not told apart.
The logical sources of a mapping can only be local files if the mapping is one itself.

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
      "mediatorDereference": { "@id": "urn:comunica:default:dereference/mediators#main" },
      "mediatorQueryParse": { "@id": "urn:comunica:default:query-parse/mediators#main" },
      "mediatorQueryOperation": { "@id": "urn:comunica:default:query-operation/mediators#main" }
    }
  ]
}
```

### Config Parameters

* `mediatorDereference`: A mediator over the [Dereference bus](https://github.com/comunica/comunica/tree/master/packages/bus-dereference).
* `mediatorQueryParse`: A mediator over the [Query Parse bus](https://github.com/comunica/comunica/tree/master/packages/bus-query-parse).
* `mediatorQueryOperation`: A mediator over the [Query Operation bus](https://github.com/comunica/comunica/tree/master/packages/bus-query-operation).
