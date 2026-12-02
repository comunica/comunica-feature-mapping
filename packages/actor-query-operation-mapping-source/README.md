# Comunica Mapping Source Query Operation Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-query-operation-mapping-source.svg)](https://www.npmjs.com/package/@comunica/actor-query-operation-mapping-source)

A [Query Operation](https://github.com/comunica/comunica/tree/master/packages/bus-query-operation) actor
that evaluates the source operator of the [RML algebra](https://arxiv.org/abs/2503.10385):
it binds the referenced values of each record in a non-RDF data source to variables.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-query-operation-mapping-source
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-query-operation-mapping-source/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:query-operation/actors#mapping-source",
      "@type": "ActorQueryOperationMappingSource",
      "mediatorQueryOperation": { "@id": "urn:comunica:default:query-operation/mediators#main" },
      "mediatorDereference": { "@id": "urn:comunica:default:dereference/mediators#main" },
      "mediatorResolveMappingSource": { "@id": "urn:comunica:default:resolve-mapping-source/mediators#main" },
      "mediatorMergeBindingsContext": { "@id": "urn:comunica:default:merge-bindings-context/mediators#main" }
    }
  ]
}
```

### Config Parameters

* `mediatorQueryOperation`: A mediator over the [Query Operation bus](https://github.com/comunica/comunica/tree/master/packages/bus-query-operation).
* `mediatorDereference`: A mediator over the [Dereference bus](https://github.com/comunica/comunica/tree/master/packages/bus-dereference).
* `mediatorResolveMappingSource`: A mediator over the [Resolve Mapping Source bus](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/bus-resolve-mapping-source).
* `mediatorMergeBindingsContext`: A mediator over the [Merge Bindings Context bus](https://github.com/comunica/comunica/tree/master/packages/bus-merge-bindings-context).
