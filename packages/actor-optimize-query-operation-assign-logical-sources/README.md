# Comunica Assign Logical Sources Optimize Query Operation Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-optimize-query-operation-assign-logical-sources.svg)](https://www.npmjs.com/package/@comunica/actor-optimize-query-operation-assign-logical-sources)

An [Optimize Query Operation](https://github.com/comunica/comunica/tree/master/packages/bus-optimize-query-operation) actor
that identifies the logical source of every `SOURCE` operation without query source, and assigns it as its query source.
`SOURCE` operations that read the same records share their query source.
[`@comunica/actor-optimize-query-operation-group-sources`](https://github.com/comunica/comunica/tree/master/packages/actor-optimize-query-operation-group-sources),
after it, moves the operations that a logical source accepts into it, such as filters.

It skips the view definitions of a mapping, which are optimized again once unfolded into a query,
as query sources per view would keep the self-joins of the query from being eliminated.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-optimize-query-operation-assign-logical-sources
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-optimize-query-operation-assign-logical-sources/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:optimize-query-operation/actors#assign-logical-sources",
      "@type": "ActorOptimizeQueryOperationAssignLogicalSources",
      "mediatorQuerySourceIdentify": { "@id": "urn:comunica:default:query-source-identify/mediators#main" },
      "beforeActors": { "@id": "urn:comunica:default:optimize-query-operation/actors#group-sources" }
    }
  ]
}
```

### Config Parameters

* `mediatorQuerySourceIdentify`: A mediator over the [Query Source Identify bus](https://github.com/comunica/comunica/tree/master/packages/bus-query-source-identify).
* `beforeActors`: Group Sources must come after it, to group operations into the assigned query sources.
