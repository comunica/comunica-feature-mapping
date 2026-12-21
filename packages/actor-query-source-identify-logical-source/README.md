# Comunica Logical Source Query Source Identify Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-query-source-identify-logical-source.svg)](https://www.npmjs.com/package/@comunica/actor-query-source-identify-logical-source)

A [Query Source Identify](https://github.com/comunica/comunica/tree/master/packages/bus-query-source-identify) actor
that identifies the logical sources of mappings: non-RDF data, such as a CSV or JSON file.
Such a source only evaluates the `SOURCE` operation, which is the source operator of the [RML algebra](https://arxiv.org/abs/2503.10385):
it binds the values that the references select in each record to variables
([definition and example](https://github.com/comunica/comunica-feature-mapping/blob/main/packages/traqula-algebra-rml-alpha/algebra-equivalence.md#2-the-source-operation)).

It handles the query sources of type `logicalSource`, with the URL or path of the data as value, and a `referenceFormulation`,
see `IQuerySourceUnidentifiedLogicalSource` of [`@comunica/utils-mapping`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/utils-mapping):

```typescript
{ type: 'logicalSource', value: 'people.csv', referenceFormulation: 'http://w3id.org/rml/CSV' }
```

[`@comunica/actor-query-operation-mapping-source`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-query-operation-mapping-source)
has them identified for the `SOURCE` operations that name them.
The resolver that an actor on the [Resolve Mapping Source bus](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/bus-resolve-mapping-source) gives reads the records, by reference formulation.
A source with a reference formulation that no actor supports is rejected before its data is fetched.

## Shared records

The `SOURCE` operations of a query that read the same records share one read of the data, so a query is answered over one version of it.
The optimized query tells which references they need, so the values of all of them are selected at once.

* An operation never waits for another one to read a record. A hash join reads one side in full before the other,
  so [pipelining to several consumers with a limited buffer](https://doi.org/10.1145/375551.375561) can stall forever.
* A record stays in memory until every operation has read it: briefly in a union, and for the whole read in a join.
  A query with a property path or an `EXISTS` keeps all records, as those evaluate operations repeatedly.
* An operation that a property path creates reads the data again if it needs other references than those before it.
* If the data or a reference of it is invalid, every operation that shares the read fails.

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
* `mediatorResolveMappingSource`: A mediator over the [Resolve Mapping Source bus](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/bus-resolve-mapping-source).
* `mediatorMergeBindingsContext`: A mediator over the [Merge Bindings Context bus](https://github.com/comunica/comunica/tree/master/packages/bus-merge-bindings-context).
* `beforeActors`: The hypermedia actor accepts any URL, so this actor must come before it, in engines that have it.
