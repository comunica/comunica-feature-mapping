# Comunica Unfold View Sources Optimize Query Operation Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-optimize-query-operation-unfold-view-sources.svg)](https://www.npmjs.com/package/@comunica/actor-optimize-query-operation-unfold-view-sources)

An [Optimize Query Operation](https://github.com/comunica/comunica/tree/master/packages/bus-optimize-query-operation) actor
that replaces the quad patterns that are assigned to a view by the operations that define the quads of the view.
The following optimizations and the query planning then see through the view, down to the sources it is defined on.

A view is a query source that implements `IQuerySourceView` of [`@comunica/utils-mapping`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/utils-mapping),
such as the RML mappings of [`@comunica/actor-query-source-identify-rml`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-query-source-identify-rml).
This actor must run after the actor that assigns sources to patterns.

The `SOURCE` operations of a mapping are unfolded in turn if their logical source is a view, which implements `IQuerySourceLogicalSourceView`,
such as a SPARQL query of [`@comunica/actor-query-source-identify-logical-source-sparql`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-query-source-identify-logical-source-sparql).
A pattern over a mapping of a SPARQL query thus unfolds twice: into the mapping, and then into the query over its source.
The views in what a view unfolds into are unfolded in turn, until none is left, so a view must not unfold into itself.

As Comunica identifies each source of a query once, this actor identifies each distinct logical source once,
for the `SOURCE` operations with the same source, reference formulation, iterator and context.
A `SOURCE` operation whose logical source is no view gets that logical source assigned, which then evaluates it.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-optimize-query-operation-unfold-view-sources
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-optimize-query-operation-unfold-view-sources/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:optimize-query-operation/actors#unfold-view-sources",
      "@type": "ActorOptimizeQueryOperationUnfoldViewSources",
      "mediatorQuerySourceIdentify": { "@id": "urn:comunica:default:query-source-identify/mediators#main" }
    }
  ]
}
```

### Config Parameters

* `mediatorQuerySourceIdentify`: A mediator over the [Query Source Identify bus](https://github.com/comunica/comunica/tree/master/packages/bus-query-source-identify), to identify the logical sources of `SOURCE` operations with.
