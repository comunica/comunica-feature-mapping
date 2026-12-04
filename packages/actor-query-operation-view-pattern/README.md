# Comunica View Pattern Query Operation Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-query-operation-view-pattern.svg)](https://www.npmjs.com/package/@comunica/actor-query-operation-view-pattern)

A [Query Operation](https://github.com/comunica/comunica/tree/master/packages/bus-query-operation) actor
that evaluates the quad patterns that are assigned to a view,
by unfolding them into the operations that define the quads of the view, and evaluating those.

Most patterns over a view never reach this actor, as
[`@comunica/actor-optimize-query-operation-unfold-view-sources`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/actor-optimize-query-operation-unfold-view-sources)
unfolds them while optimizing. This actor is for the patterns that only exist while a query is evaluated,
such as those of a recursive property path. Without it, these reach the view itself, which evaluates nothing.

A view is a query source that implements `IQuerySourceView` of [`@comunica/utils-mapping`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/utils-mapping),
such as the RML mappings of [`@comunica/actor-query-source-identify-rml`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/actor-query-source-identify-rml).
The actor that queries sources also accepts these patterns; the mediator chooses this actor, as it tests with fewer requests.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-query-operation-view-pattern
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-query-operation-view-pattern/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:query-operation/actors#view-pattern",
      "@type": "ActorQueryOperationViewPattern",
      "mediatorQueryOperation": { "@id": "urn:comunica:default:query-operation/mediators#main" }
    }
  ]
}
```

### Config Parameters

* `mediatorQueryOperation`: A mediator over the [Query Operation bus](https://github.com/comunica/comunica/tree/master/packages/bus-query-operation).
