# Comunica Logical Source Query Source Identify Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-query-source-identify-logical-source.svg)](https://www.npmjs.com/package/@comunica/actor-query-source-identify-logical-source)

A [Query Source Identify](https://github.com/comunica/comunica/tree/master/packages/bus-query-source-identify) actor
that identifies the logical sources of mappings: non-RDF data, such as a CSV or JSON file.
Such a source only evaluates the source operator of the [RML algebra](https://arxiv.org/abs/2503.10385),
which binds the referenced values of each record to variables.

It handles the query sources of type `logicalSource`, with a `referenceFormulation`,
see `IQuerySourceUnidentifiedLogicalSource` of [`@comunica/utils-mapping`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/utils-mapping).

The data of a source is only fetched when its bindings are read, and again for every operation that reads it.
The number of bindings is estimated before that, from the size of the data:
the source asks for it once, without the data itself (`HEAD` over HTTP), when Comunica first asks for its selector shape.
Without a size, or for a reference formulation that can not estimate from it, the number is unknown.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-query-source-identify-logical-source
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-query-source-identify-logical-source/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:query-source-identify/actors#logical-source",
      "@type": "ActorQuerySourceIdentifyLogicalSource",
      "mediatorDereference": { "@id": "urn:comunica:default:dereference/mediators#main" },
      "mediatorResolveMappingSource": { "@id": "urn:comunica:default:resolve-mapping-source/mediators#main" },
      "mediatorMergeBindingsContext": { "@id": "urn:comunica:default:merge-bindings-context/mediators#main" },
      "beforeActors": { "@id": "urn:comunica:default:query-source-identify/actors#hypermedia" }
    }
  ]
}
```

### Config Parameters

* `mediatorDereference`: A mediator over the [Dereference bus](https://github.com/comunica/comunica/tree/master/packages/bus-dereference).
* `mediatorResolveMappingSource`: A mediator over the [Resolve Mapping Source bus](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/bus-resolve-mapping-source).
* `mediatorMergeBindingsContext`: A mediator over the [Merge Bindings Context bus](https://github.com/comunica/comunica/tree/master/packages/bus-merge-bindings-context).
* `beforeActors`: The hypermedia actor accepts any URL, so this actor must come before it, in engines that have it.
