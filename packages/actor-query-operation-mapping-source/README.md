# Comunica Mapping Source Query Operation Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-query-operation-mapping-source.svg)](https://www.npmjs.com/package/@comunica/actor-query-operation-mapping-source)

A [Query Operation](https://github.com/comunica/comunica/tree/master/packages/bus-query-operation) actor
that evaluates the `SOURCE` operation of [`@traqula/algebra-rml-alpha`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/traqula-algebra-rml-alpha#the-lowering-into-sparql),
which reads the records of a logical source of a mapping.

Such an operation only names its logical source.
This actor has that logical source identified as a query source of type `logicalSource`,
assigns the operation to it, and has it evaluated as any operation with a query source.
The `sourceContext` in the metadata of the operation, if it has one, is the context of that query source.
It does not take a `SOURCE` operation that already has a query source,
which [`@comunica/actor-optimize-query-operation-assign-logical-sources`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-optimize-query-operation-assign-logical-sources)
assigns to those of an optimized query; this actor evaluates those that are created later.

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
      "mediatorQuerySourceIdentify": { "@id": "urn:comunica:default:query-source-identify/mediators#main" }
    }
  ]
}
```

### Config Parameters

* `mediatorQueryOperation`: A mediator over the [Query Operation bus](https://github.com/comunica/comunica/tree/master/packages/bus-query-operation).
* `mediatorQuerySourceIdentify`: A mediator over the [Query Source Identify bus](https://github.com/comunica/comunica/tree/master/packages/bus-query-source-identify).
