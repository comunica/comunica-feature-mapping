# Comunica Eliminate Redundant Self Joins Optimize Query Operation Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-optimize-query-operation-eliminate-redundant-self-joins.svg)](https://www.npmjs.com/package/@comunica/actor-optimize-query-operation-eliminate-redundant-self-joins)

An [Optimize Query Operation](https://github.com/comunica/comunica/tree/master/packages/bus-optimize-query-operation) actor
that drops each operand of a join that another operand implies, so the sources it reads are read once less.
After [`@comunica/actor-optimize-query-operation-unfold-view-sources`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-optimize-query-operation-unfold-view-sources),
the class pattern of `?s a ex:Stop ; ex:name ?name` no longer reads the logical source of the triples map a second time.
Neither does a referencing object map whose parent and child triples maps share a logical source, if the joined columns determine one side.

Another operand implies an operand if a homomorphism maps the operand into it.
Both have to be conjunctive queries for that: joins, filters, binds, projections and `DISTINCT`s over quad patterns and `SOURCE` operations.
The homomorphism maps:

* each variable onto a group of the other operand, whose values are equal in every solution of it: by copies, by calls of one function on equal arguments and by `sameTerm` conditions.
  These are the groups of the `BindingClusterSet` of [`@comunica/utils-mapping`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/utils-mapping);
* each quad pattern onto one over the same source, and each `SOURCE` operation onto one over the same logical source with its references;
* each condition onto one of the other operand, or onto true;
* each variable that the operand shares with the other operands onto itself.

The operand is then dropped if:

* both operands bind the shared variables in every solution;
* the shared variables determine the other ones of the operand: by its binds and `sameTerm` conditions, as the positions of a triple term, or as the parts of a template whose value splits in one way, such as `city {city}`.
  A template only determines the string value of a part, unless the facts on its `SOURCE` operation declare the part an `xsd:string` literal;
* it is a `DISTINCT`, or the duplicates of the join are ignored, as it is within a `DISTINCT` or `REDUCED`.

Its other variables are bound to the constant or a variable of the group they map onto, or computed by their binds.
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
