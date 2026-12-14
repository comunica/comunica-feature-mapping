# Comunica Merge Constructs Optimize Query Operation Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-optimize-query-operation-merge-constructs.svg)](https://www.npmjs.com/package/@comunica/actor-optimize-query-operation-merge-constructs)

An [Optimize Query Operation](https://github.com/comunica/comunica/tree/master/packages/bus-optimize-query-operation) actor
that merges the constructs of a union that read the same records into one construct, with all of their references and templates,
so that a triples map with several predicate-object maps reads its logical source once.

A construct is merged if it is binds over one `SOURCE` operation, and its filters only drop solutions that its template gives no triples for:
each condition is true, or `BOUND(?v)` where every template triple has a variable that is unbound without `?v`.
A `SOURCE` leaves a reference without a value unbound, and a construct skips the template triples with unbound variables,
so the merged construct gives the same quads.
The binds of a construct then also evaluate on the records that its filters dropped,
so a function that stops the query on an invalid value can stop it on such a record too.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-optimize-query-operation-merge-constructs
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-optimize-query-operation-merge-constructs/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:optimize-query-operation/actors#merge-constructs",
      "@type": "ActorOptimizeQueryOperationMergeConstructs"
    }
  ]
}
```
