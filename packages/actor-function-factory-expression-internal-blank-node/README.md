# Comunica Expression Function Internal Blank Node Function Factory Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-function-factory-expression-internal-blank-node.svg)](https://www.npmjs.com/package/@comunica/actor-function-factory-expression-internal-blank-node)

A [function factory](https://github.com/comunica/comunica/tree/master/packages/bus-function-factory) actor
that constructs an expression function capable of evaluating `<internal://blank>(?a, ?b, …)`,
which gives the same blank node for the same arguments.
This is unlike `BNODE(?value)`, which gives a different blank node in every solution.

The label encodes the arguments as [sparql-view-unfold](https://github.com/jitsedesmet/sparql-view-unfold) does:
each argument by its term type and its strings, every string as `,<length>:<string>`, so that it needs no escaping
and arguments are kept apart.
Unlike there, an argument that is unbound or errors makes the call error, so that no blank node is generated,
as RML requires for a missing referenced value.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-function-factory-expression-internal-blank-node
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-function-factory-expression-internal-blank-node/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:function-factory/actors#expression-function-internal-blank-node",
      "@type": "ActorFunctionFactoryExpressionInternalBlankNode"
    }
  ]
}
```
