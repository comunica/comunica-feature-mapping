# Comunica Eliminate Redundant Self Joins Optimize Query Operation Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-optimize-query-operation-eliminate-redundant-self-joins.svg)](https://www.npmjs.com/package/@comunica/actor-optimize-query-operation-eliminate-redundant-self-joins)

An [Optimize Query Operation](https://github.com/comunica/comunica/tree/master/packages/bus-optimize-query-operation) actor
that drops each operand of a join that another operand implies, so the sources it reads are read once less.
After [`@comunica/actor-optimize-query-operation-unfold-view-sources`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-optimize-query-operation-unfold-view-sources),
the class pattern of `?s a ex:Stop ; ex:name ?name` no longer reads the logical source of the triples map a second time.
Neither does a referencing object map whose parent and child triples maps share a logical source, if the joined columns determine one side.

An operand is implied if both operands are conjunctive queries: joins, filters, binds, projections and `DISTINCT`s
over quad patterns and `SOURCE` operations. A homomorphism has to map the patterns of the operand onto patterns over the same source,
its `SOURCE` operations onto ones over the same logical source with its references, and its conditions and the binds they read onto equal ones,
while keeping the variables that it shares with the other operands, whose binds it maps too, and which both bind in every solution.
The shared variables have to determine its other variables, through binds and copies. A bind also maps onto a bind of what a variable copies.
Those are bound to their images, or computed by their binds over those images.
A variable may also be determined up to its string value, through a mapping function that keeps it, such as `to-literal(xsd:string, ?x)` of a join key.
It is then only bound to its image if the join only matters as a set, and nothing reads more than its string value:
mapping functions such as `to-iri` read their arguments that way, which `MAPPING_FUNCTIONS_OF_STRING_VALUES` of `@comunica/utils-mapping` lists.
The operand has to be a `DISTINCT`, or the join has to be within a `DISTINCT` or `REDUCED`, through operations without fresh terms per solution, so that the number of its solutions does not matter.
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
