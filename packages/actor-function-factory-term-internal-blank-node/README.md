# Comunica Term Function Internal Blank Node Function Factory Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-function-factory-term-internal-blank-node.svg)](https://www.npmjs.com/package/@comunica/actor-function-factory-term-internal-blank-node)

A [function factory](https://github.com/comunica/comunica/tree/master/packages/bus-function-factory) actor
that constructs a [term function](https://github.com/comunica/comunica/tree/master/packages/bus-function-factory/lib/ActorFunctionFactory.ts)
capable of evaluating `<internal://blank>(?a, ?b, …)`, which gives the same blank node for the same arguments.
This is unlike `BNODE(?value)`, which gives a different blank node in every solution.

The label is unique for the term type and the value of each argument, in order.
So equal arguments give the same blank node, wherever the call is, and literals with the same lexical form are equal.
A call gives no blank node if one of its arguments has no value.

The RML translation passes the scope of the mapping, the string that a blank node map generates, and the graph of the generated quad,
as [RML-Core](https://w3id.org/rml/core/spec/#scope-of-blank-nodes) scopes a blank node to its graph.
RML identifies a blank node by that string, so two maps, or two records, that generate the same string
give the same blank node in the same graph, also in different triples maps.
Those clashes are intended: see [kg-construct/rml-core#47](https://github.com/kg-construct/rml-core/issues/47#issuecomment-1123785592).
A blank node map without expression generates no string: the translation passes the identity of the map and the position of the record instead.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-function-factory-term-internal-blank-node
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-function-factory-term-internal-blank-node/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:function-factory/actors#term-function-internal-blank-node",
      "@type": "ActorFunctionFactoryTermInternalBlankNode"
    }
  ]
}
```
