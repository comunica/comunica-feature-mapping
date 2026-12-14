# Comunica Document Query Source Identify Logical Source Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-query-source-identify-logical-source-document.svg)](https://www.npmjs.com/package/@comunica/actor-query-source-identify-logical-source-document)

A [Query Source Identify Logical Source](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/bus-query-source-identify-logical-source) actor
that identifies the logical sources of documents with non-RDF data, such as a CSV or JSON file.
Such a source only evaluates the `SOURCE` operation, which is the source operator of the [RML algebra](https://arxiv.org/abs/2503.10385):
it binds the values that the references select in each record to variables
([definition and example](https://github.com/comunica/comunica-feature-mapping/blob/main/packages/traqula-algebra-rml-alpha/algebra-equivalence.md#2-the-source-operation)).

It handles the logical sources of the source type `document`, with the URL or path of the data as value:

```typescript
{ type: 'logicalSource', sourceType: 'document', value: 'people.csv', referenceFormulation: 'http://w3id.org/rml/CSV' }
```

An actor on the [Resolve Mapping Source bus](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/bus-resolve-mapping-source) reads the records, by reference formulation.
A source with a reference formulation that no actor supports is rejected before its data is fetched.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-query-source-identify-logical-source-document
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-query-source-identify-logical-source-document/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:query-source-identify-logical-source/actors#document",
      "@type": "ActorQuerySourceIdentifyLogicalSourceDocument",
      "mediatorDereference": { "@id": "urn:comunica:default:dereference/mediators#main" },
      "mediatorResolveMappingSource": { "@id": "urn:comunica:default:resolve-mapping-source/mediators#main" },
      "mediatorMergeBindingsContext": { "@id": "urn:comunica:default:merge-bindings-context/mediators#main" }
    }
  ]
}
```

### Config Parameters

* `mediatorDereference`: A mediator over the [Dereference bus](https://github.com/comunica/comunica/tree/master/packages/bus-dereference).
* `mediatorResolveMappingSource`: A mediator over the [Resolve Mapping Source bus](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/bus-resolve-mapping-source).
* `mediatorMergeBindingsContext`: A mediator over the [Merge Bindings Context bus](https://github.com/comunica/comunica/tree/master/packages/bus-merge-bindings-context).
