# Comunica Materialize View Sources Optimize Query Operation Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-optimize-query-operation-materialize-view-sources.svg)](https://www.npmjs.com/package/@comunica/actor-optimize-query-operation-materialize-view-sources)

An [Optimize Query Operation](https://github.com/comunica/comunica/tree/master/packages/bus-optimize-query-operation) actor
that loads the quads of a view that a query reads repeatedly into a store, and has the query read them from there.
[`@comunica/actor-optimize-query-operation-unfold-view-sources`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-optimize-query-operation-unfold-view-sources)
unfolds the other patterns over the view, so this actor must run before it, and after the actors that assign sources and rewrite paths into patterns.

## What is materialized

| Read repeatedly | Loaded |
|-|-|
| The steps of a recursive path, such as `ex:p+` | The quads with the predicates of the path, or all quads for a negated property set |
| The nodes of a graph, for a path that matches each with itself, such as `?x ex:p? ?y` | All quads |
| The patterns of an `EXISTS`, which is evaluated for each solution | The quads that match them |

Only the quads of the graphs that these read are loaded. Another pattern or path step of the query reads the store too if all its quads are loaded.
The store only lives as long as the plan of the query, so it is never out of date.
It is loaded in full while the query is optimized, so a query with a `LIMIT` waits for that too, and a source that never ends can not be read repeatedly.

What is read once is not materialized, however many patterns there are. The optimizers prune most of the view for the patterns of a join,
while a store needs all quads of each pattern.

## The store

The quads are loaded into an ordered [`RdfStore`](https://github.com/rubensworks/rdf-stores.js), as that takes less than a third of the memory of an unordered one.
Merge joins do not use its order yet, see `hideOrder`.
A store that can be read while it is loaded, such as [`rdf-streaming-store`](https://github.com/comunica/rdf-streaming-store.js), takes longer, also to the first solution.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-optimize-query-operation-materialize-view-sources
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-optimize-query-operation-materialize-view-sources/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:optimize-query-operation/actors#materialize-view-sources",
      "@type": "ActorOptimizeQueryOperationMaterializeViewSources",
      "mediatorQueryOperation": { "@id": "urn:comunica:default:query-operation/mediators#main" },
      "mediatorQuerySourceIdentify": { "@id": "urn:comunica:default:query-source-identify/mediators#main" },
      "beforeActors": { "@id": "urn:comunica:default:optimize-query-operation/actors#unfold-view-sources" }
    }
  ]
}
```

### Config Parameters

* `mediatorQueryOperation`: A mediator over the [Query Operation bus](https://github.com/comunica/comunica/tree/master/packages/bus-query-operation).
* `mediatorQuerySourceIdentify`: A mediator over the [Query Source Identify bus](https://github.com/comunica/comunica/tree/master/packages/bus-query-source-identify).
