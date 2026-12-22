# Comunica Extend Chain Query Operation Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-query-operation-extend-chain.svg)](https://www.npmjs.com/package/@comunica/actor-query-operation-extend-chain)

A [Query Operation](https://github.com/comunica/comunica/tree/master/packages/bus-query-operation) actor
that handles [SPARQL `BIND`](https://www.w3.org/TR/sparql11-query/#bind) operations,
evaluating a whole chain of nested `EXTEND` operations at once.
It replaces [`@comunica/actor-query-operation-extend`](https://github.com/comunica/comunica/tree/master/packages/actor-query-operation-extend),
which evaluates one `EXTEND` at a time.

The binds of the chain are grouped so that no bind reads a variable bound in its own group,
and each group extends the solutions in one stream, piped into the next.
A bind joins the group after the last one binding a variable it reads,
and never precedes a bind that reads its variable unbound.
For example, the chain `A - B - C - D - E` in which `C` reads `A`, `E` reads `C` and `D` reads `B`
is evaluated as `(A & B) - (C & D) - E`.

A call of a mapping function without a value for one of its variables generates no term, so it is not evaluated,
and gives no warning, unlike any other expression that errors.

The chain stops below an `EXTEND` with a query source, which that source evaluates,
and this actor does not take an `EXTEND` with a query source.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-query-operation-extend-chain
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-query-operation-extend-chain/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:query-operation/actors#extend",
      "@type": "ActorQueryOperationExtendChain",
      "mediatorQueryOperation": { "@id": "urn:comunica:default:query-operation/mediators#main" },
      "mediatorExpressionEvaluatorFactory": { "@id": "urn:comunica:default:expression-evaluator-factory/mediators#main" }
    }
  ]
}
```

### Config Parameters

* `mediatorQueryOperation`: A mediator over the [Query Operation bus](https://github.com/comunica/comunica/tree/master/packages/bus-query-operation).
* `mediatorExpressionEvaluatorFactory`: A mediator over the [Expression Evaluator Factory bus](https://github.com/comunica/comunica/tree/master/packages/bus-expression-evaluator-factory).
