# Comunica Abstract Logical Source Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-abstract-logical-source.svg)](https://www.npmjs.com/package/@comunica/actor-abstract-logical-source)

The base of the [Query Source Identify](https://github.com/comunica/comunica/tree/master/packages/bus-query-source-identify) actors
that identify the logical sources of mappings: non-RDF data, such as a CSV or JSON file, with one actor per reference formulation.
A logical source is a query source of type `logicalSource`, see `IQuerySourceUnidentifiedLogicalSource` of [`@comunica/utils-mapping`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/utils-mapping):

```typescript
{ type: 'logicalSource', value: 'people.csv', referenceFormulation: 'http://w3id.org/rml/CSV' }
```

Its selector shape accepts the `SOURCE` operation, which is the source operator of the [RML algebra](https://arxiv.org/abs/2503.10385)
([definition and example](https://github.com/comunica/comunica-feature-mapping/blob/main/packages/traqula-algebra-rml-alpha/algebra-equivalence.md#2-the-source-operation)),
under any number of filters, with any expression.
[`@comunica/actor-optimize-query-operation-group-sources`](https://github.com/comunica/comunica/tree/master/packages/actor-optimize-query-operation-group-sources)
moves the filters on a `SOURCE` operation into its query source.

The work is split over this package and a subclass per reference formulation:

* `QuerySourceLogicalSource` dereferences the data and determines its size, has the subclass push conditions into what it reads,
  turns the values of each record into bindings, evaluates the conditions it did not push down, and reports metadata.
  A record gives one binding per combination of its values, so none if a reference has no value.
* A subclass reads the records with the iterator, evaluates the references, gives the values their natural datatype,
  and estimates the number of records. It may push conditions into its iterator and references.

In a physical query plan, the source query of a logical source is the `SOURCE` operation it reads, and the filter it evaluates itself.

## The order of records

A logical source gives an entry for every record that the iterator selects, also for one without values.
The order of the entries is the same every time for the same data and iterator,
as the `eval` of a source type in the RML algebra is a function to a sequence (Definition 4).
The logical source numbers the records in that order, and a blank node map without expression uses that number to identify a record.
Each normalized triples map of a mapping reads the data on its own, so the numbers have to agree between reads,
and conditions are only pushed into the iterator of a `SOURCE` operation that does not number its records.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-abstract-logical-source
```
