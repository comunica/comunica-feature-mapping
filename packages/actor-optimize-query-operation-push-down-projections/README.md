# Comunica Push Down Projections Optimize Query Operation Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-optimize-query-operation-push-down-projections.svg)](https://www.npmjs.com/package/@comunica/actor-optimize-query-operation-push-down-projections)

An [Optimize Query Operation](https://github.com/comunica/comunica/tree/master/packages/bus-optimize-query-operation) actor
that drops every BIND (extend) whose variable nothing above reads, narrows every projection to the variables read above it,
and drops a projection that keeps every variable of the projection, CONSTRUCT template or ASK right above it, possibly through unions and filters, and every variable those filters read.
Below a `DISTINCT` or `REDUCED`, every variable is read up to the next projection, and an EXISTS or SERVICE is left as it is.
After [`@comunica/actor-optimize-query-operation-prune-empty-operations`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-optimize-query-operation-prune-empty-operations),
it drops the constants of a view that [`@comunica/actor-optimize-query-operation-pull-up-extends`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-optimize-query-operation-pull-up-extends)
could not float out of the union of its definitions.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-optimize-query-operation-push-down-projections
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-optimize-query-operation-push-down-projections/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:optimize-query-operation/actors#push-down-projections",
      "@type": "ActorOptimizeQueryOperationPushDownProjections"
    }
  ]
}
```
