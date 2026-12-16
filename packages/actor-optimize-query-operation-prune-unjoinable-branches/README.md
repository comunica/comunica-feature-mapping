# Comunica Prune Unjoinable Branches Optimize Query Operation Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-optimize-query-operation-prune-unjoinable-branches.svg)](https://www.npmjs.com/package/@comunica/actor-optimize-query-operation-prune-unjoinable-branches)

An [Optimize Query Operation](https://github.com/comunica/comunica/tree/master/packages/bus-optimize-query-operation) actor
that replaces each union branch and join operand that never joins by `FILTER(false)`.
It never joins if it certainly binds a variable that another operand of a join, or the left operand of the `OPTIONAL` or `MINUS` whose right operand it is in, certainly binds to terms that are never the same:
of other term types, or IRIs of templates whose fixed text differs, which [`@comunica/utils-mapping`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/utils-mapping) decides with word equations.
After [`@comunica/actor-optimize-query-operation-unfold-view-sources`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-optimize-query-operation-unfold-view-sources),
it drops the view definitions of a pattern whose terms never join with those of the other patterns,
which [`@comunica/actor-optimize-query-operation-prune-empty-operations`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-optimize-query-operation-prune-empty-operations) then removes.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-optimize-query-operation-prune-unjoinable-branches
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-optimize-query-operation-prune-unjoinable-branches/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:optimize-query-operation/actors#prune-unjoinable-branches",
      "@type": "ActorOptimizeQueryOperationPruneUnjoinableBranches"
    }
  ]
}
```
