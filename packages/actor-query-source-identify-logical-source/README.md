# Comunica Logical Source Query Source Identify Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-query-source-identify-logical-source.svg)](https://www.npmjs.com/package/@comunica/actor-query-source-identify-logical-source)

A [Query Source Identify](https://github.com/comunica/comunica/tree/master/packages/bus-query-source-identify) actor
that identifies the logical sources of mappings, as the hypermedia actor of Comunica identifies hypermedia sources:
it has the actor of their source type and reference formulation on the
[Query Source Identify Logical Source bus](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/bus-query-source-identify-logical-source) identify them.

It handles the query sources of type `logicalSource`, with a source type, the URL or path of the data as value, and a `referenceFormulation`,
see `IQuerySourceUnidentifiedLogicalSource` of [`@comunica/utils-mapping`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/utils-mapping):

```typescript
{ type: 'logicalSource', sourceType: 'document', value: 'people.csv', referenceFormulation: 'http://w3id.org/rml/CSV' }
```

[`@comunica/actor-query-operation-mapping-source`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-query-operation-mapping-source)
and [`@comunica/actor-optimize-query-operation-unfold-view-sources`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-optimize-query-operation-unfold-view-sources)
have them identified for the `SOURCE` operations that name them.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-query-source-identify-logical-source
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-query-source-identify-logical-source/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:query-source-identify/actors#logical-source",
      "@type": "ActorQuerySourceIdentifyLogicalSource",
      "mediatorQuerySourceIdentifyLogicalSource": { "@id": "urn:comunica:default:query-source-identify-logical-source/mediators#main" },
      "beforeActors": { "@id": "urn:comunica:default:query-source-identify/actors#hypermedia" }
    }
  ]
}
```

### Config Parameters

* `mediatorQuerySourceIdentifyLogicalSource`: A mediator over the [Query Source Identify Logical Source bus](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/bus-query-source-identify-logical-source).
* `beforeActors`: The hypermedia actor accepts any URL, so this actor must come before it, in engines that have it.
