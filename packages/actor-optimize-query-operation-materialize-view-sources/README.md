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
| The patterns of an `EXISTS`, which is evaluated for each solution | The quads with their predicates, or all quads for a variable predicate |

Any other pattern or path step with a loaded predicate reads the store too, as that costs less than unfolding it.
The store only lives as long as the plan of the query, so it is never out of date.

A pattern that is read once is not materialized, however many there are. The optimizers drop most of the view for the patterns of a join,
which is lost when their quads are loaded: that takes over 20 times as long for some GTFS-Madrid-Bench queries, and saves at most a quarter for others.

## The store

The store is an ordered [`RdfStore`](https://github.com/rubensworks/rdf-stores.js), which takes a third of the memory of an unordered one, and enables merge joins between patterns.
Its order is hidden from paths, as the path actors of Comunica 5.6 report it as the order of their own solutions, which makes a merge join lose some.
A store that is queried while it is loaded, such as [`rdf-streaming-store`](https://github.com/comunica/rdf-streaming-store.js), takes about twice as long, and does not give the first solution earlier.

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
