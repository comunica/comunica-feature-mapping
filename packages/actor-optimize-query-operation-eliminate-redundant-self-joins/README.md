# Comunica Eliminate Redundant Self Joins Optimize Query Operation Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-optimize-query-operation-eliminate-redundant-self-joins.svg)](https://www.npmjs.com/package/@comunica/actor-optimize-query-operation-eliminate-redundant-self-joins)

An [Optimize Query Operation](https://github.com/comunica/comunica/tree/master/packages/bus-optimize-query-operation) actor
that drops each operand of a join that another operand implies, so the sources it reads are read once less.
After [`@comunica/actor-optimize-query-operation-unfold-view-sources`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-optimize-query-operation-unfold-view-sources),
the class pattern of `?s a ex:Stop ; ex:name ?name` no longer reads the logical source of the triples map a second time.
Neither does a referencing object map whose parent and child triples maps share a logical source, if the joined columns determine one side.

An operand is implied if both operands are conjunctive queries: joins, filters, binds, projections and `DISTINCT`s
over quad patterns and `SOURCE` operations, and a homomorphism maps the operand into the other one.
It maps each variable onto a group of the other operand, whose values are equal in every solution of that operand:
by copies, by calls of one function on equal arguments and by `sameTerm` conditions, as the `BindingClusterSet` of
[`@comunica/utils-mapping`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/utils-mapping) says.
Up to those groups, it has to map the patterns of the operand onto patterns over the same source,
its `SOURCE` operations onto ones over the same logical source with its references, and its conditions onto conditions or onto true,
while keeping the variables that it shares with the other operands, which both bind in every solution.
The shared variables have to determine its other variables, through binds, copies and `sameTerm` conditions, through a triple term, which determines its positions,
and through a key of a template whose value splits in one way, such as `city {city}`, which determines the string values of its parts:
a part that the facts on its `SOURCE` operation declare an `xsd:string` literal is then determined too.
Those are computed from the variables that the other operand binds in every solution: as a constant, as one of those variables, or as a call whose arguments can be computed.
A triple term that the other operand always binds gives its positions as well, so a variable that it hides within one is read with `SUBJECT`, `PREDICATE` or `OBJECT`.
The operand has to be a `DISTINCT`, or the duplicates of the join have to be ignored: it is within a `DISTINCT` or `REDUCED`, through operations whose solutions as a set only depend on those of their inputs.
Dropping the operand keeps the solutions of the join and never raises their multiplicities, which a `REDUCED` allows as well, as it may give each solution any multiplicity from one to the one it has without it.
This removes no join that needs a key, such as joining two properties of one subject: two records can generate the same subject.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-optimize-query-operation-eliminate-redundant-self-joins
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-optimize-query-operation-eliminate-redundant-self-joins/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:optimize-query-operation/actors#eliminate-redundant-self-joins",
      "@type": "ActorOptimizeQueryOperationEliminateRedundantSelfJoins"
    }
  ]
}
```
