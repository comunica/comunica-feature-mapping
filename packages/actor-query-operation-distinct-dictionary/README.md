# Comunica Distinct Dictionary Query Operation Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-query-operation-distinct-dictionary.svg)](https://www.npmjs.com/package/@comunica/actor-query-operation-distinct-dictionary)

A [Query Operation](https://github.com/comunica/comunica/tree/master/packages/bus-query-operation) actor
that handles [Distinct](https://www.w3.org/TR/sparql11-query/#sparqlAlgebra) operations with dictionary encoding:
it stores every distinct term once under an integer identifier, and each quad or bindings as the identifiers of its terms.

This actor is experimental, and not part of the RML config yet:
a JavaScript `Map` holds at most about 16.7 million entries, so it fails on results with more distinct terms of one kind.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-query-operation-distinct-dictionary
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-query-operation-distinct-dictionary/^5.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:query-operation/actors#distinct-dictionary",
      "@type": "ActorQueryOperationDistinctDictionary",
      "mediatorQueryOperation": { "@id": "urn:comunica:default:query-operation/mediators#main" }
    }
  ]
}
```

### Config Parameters

* `mediatorQueryOperation`: A mediator over the [Query Operation bus](https://github.com/comunica/comunica/tree/master/packages/bus-query-operation).
