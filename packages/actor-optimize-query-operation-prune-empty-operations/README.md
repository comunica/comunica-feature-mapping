# Comunica Prune Empty Operations Optimize Query Operation Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-optimize-query-operation-prune-empty-operations.svg)](https://www.npmjs.com/package/@comunica/actor-optimize-query-operation-prune-empty-operations)

An [Optimize Query Operation](https://github.com/comunica/comunica/tree/master/packages/bus-optimize-query-operation) actor
that replaces every operation without solutions by the union without operands, which Comunica evaluates as nothing.
Such an operation is a `FILTER(FALSE)` or a union without operands, a join with one, or an operation over one.
A union drops such operands, and a GROUP and the solution modifiers of the query are kept.
After [`@comunica/actor-optimize-query-operation-fold-static-expressions`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-optimize-query-operation-fold-static-expressions),
it prunes the parts of a view whose constants do not match a pattern.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-optimize-query-operation-prune-empty-operations
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-optimize-query-operation-prune-empty-operations/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:optimize-query-operation/actors#prune-empty-operations",
      "@type": "ActorOptimizeQueryOperationPruneEmptyOperations"
    }
  ]
}
```
