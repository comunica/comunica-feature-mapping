# Comunica Pull Up Extends Optimize Query Operation Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-optimize-query-operation-pull-up-extends.svg)](https://www.npmjs.com/package/@comunica/actor-optimize-query-operation-pull-up-extends)

An [Optimize Query Operation](https://github.com/comunica/comunica/tree/master/packages/bus-optimize-query-operation) actor
that floats every BIND (extend) as high as the plan allows, and deletes the ones nothing above reads.
A CONSTRUCT takes the ground term of a bind, or the variable it renames, into its template instead.
A column of a VALUES that holds the same term in every row is a bind of that term, except in an EXISTS whose solution may bind its variable.

A bind passes an operation when that keeps its solutions and the variables it binds, possibly and certainly,
which [`@comunica/utils-mapping`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/utils-mapping) computes.
A bind of a constant term passes a filter by writing the term into the condition, which [`@comunica/actor-optimize-query-operation-fold-static-expressions`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-optimize-query-operation-fold-static-expressions) then evaluates.
After [`@comunica/actor-optimize-query-operation-unfold-view-sources`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-optimize-query-operation-unfold-view-sources),
it moves the constants of a view next to the conditions that the unfolding puts on them.
The materialization engine runs it again after [`@comunica/actor-optimize-query-operation-push-down-projections`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-optimize-query-operation-push-down-projections),
which drops the projection between the CONSTRUCT of a mapping and its binds.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-optimize-query-operation-pull-up-extends
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-optimize-query-operation-pull-up-extends/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:optimize-query-operation/actors#pull-up-extends",
      "@type": "ActorOptimizeQueryOperationPullUpExtends"
    }
  ]
}
```
