# Comunica Prune Empty Operations Optimize Query Operation Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-optimize-query-operation-prune-empty-operations.svg)](https://www.npmjs.com/package/@comunica/actor-optimize-query-operation-prune-empty-operations)

An [Optimize Query Operation](https://github.com/comunica/comunica/tree/master/packages/bus-optimize-query-operation) actor
that replaces every operation without solutions by the union without operands, which Comunica evaluates as nothing.
Such an operation is a `FILTER(FALSE)`, a VALUES without rows, an operation that certainly binds a variable to no term,
like an IRI joined with a literal, or a join with, or an operation over, an empty operand.
A union drops its empty operands, a MINUS or OPTIONAL with an empty operand or a false condition becomes its left operand,
and an EXISTS of an empty pattern becomes false. A GROUP and the solution modifiers of the query are kept.
After [`@comunica/actor-optimize-query-operation-fold-static-expressions`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-optimize-query-operation-fold-static-expressions),
it prunes the parts of a view whose constants do not match a pattern.

A variable is also bound to no term if it is certainly bound to terms of shapes that are never the same term.
A function declares the shape of the terms that its calls give, as an `IShapedExpressionFunction` of
[`@comunica/utils-mapping`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/utils-mapping):
`<internal://mapping/to-iri>` over the template `http://example.org/stop/{id}` gives IRIs of that fixed text and a hole.
A join of that IRI with one of the template `http://example.org/route/{id}`, or a `sameTerm` of it with `<http://example.org/route/1>`,
is a word equation without solutions, so the join or filter is pruned
(“Query-Specific Pruning of RML Mappings” by Min Oo and Hartig does the same for the triples maps of a mapping).
A filter is pruned too if a conjunct of its condition is a `sameTerm` of two expressions that never give the same term,
such as `sameTerm(<internal://mapping/to-iri>(…, "http://example.org/stop/", ?id), <http://example.org/route/1>)`.
The actor hard-codes no function: it asks the functions that the operation calls.
This works bottom-up, so a join or condition above a union does not prune the operands of that union by itself.
A condition that [`@comunica/actor-optimize-query-operation-push-down-assertions`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-optimize-query-operation-push-down-assertions)
pushes into the operands does; a join does not yet.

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
      "@type": "ActorOptimizeQueryOperationPruneEmptyOperations",
      "mediatorFunctionFactory": { "@id": "urn:comunica:default:function-factory/mediators#main" }
    }
  ]
}
```

### Config Parameters

* `mediatorFunctionFactory`: A mediator over the [Function Factory bus](https://github.com/comunica/comunica/tree/master/packages/bus-function-factory), to ask functions for the shapes they declare.
