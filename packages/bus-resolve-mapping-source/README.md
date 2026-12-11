# Comunica Bus Resolve Mapping Source

[![npm version](https://badge.fury.io/js/%40comunica%2Fbus-resolve-mapping-source.svg)](https://www.npmjs.com/package/@comunica/bus-resolve-mapping-source)

A comunica bus for evaluating the iterator and references of a logical source on its data,
with actors per reference formulation, such as CSV, JSONPath or SPARQL results.

An actor gets the source, a function to fetch its data as a stream, the iterator and the references.
A format such as CSV fetches the data, while SPARQL results query the source.
It gives a stream with the values of each record, as literals per reference.
For the references `id` and `name` on the CSV rows `1,Alice` and `2,` under the header `id,name`:

```typescript
{ id: [ "1" ], name: [ "Alice" ] }
{ id: [ "2" ] }
```

An actor may read all data before it gives the first record.

## Why a bus

The source operator of a mapping does work that is the same for every format, and work that depends on the format:

* The logical source of [`@comunica/actor-query-source-identify-logical-source`](../actor-query-source-identify-logical-source) does the first.
  It dereferences the data when an actor fetches it, and determines its size, removes duplicate references,
  turns the values of each record into bindings, and reports metadata.
  A record gives one binding per combination of its values, so none if a reference has no value.
* An actor on this bus does the second.
  It splits the data into records with the iterator, or has this engine evaluate the iterator as a query over the source,
  evaluates the references, gives the values their natural datatype, and estimates the number of records.

A format actor therefore needs no algebra, bindings or metadata, and is tested on plain streams.
It can only optimize with what the action carries: the data it fetches, the iterator and the references.
The SPARQL actor instead queries the source with the mediators of this engine.

## The order of records

An actor gives an entry for every record that the iterator selects, also for one without values.
The order of the entries is the same every time for the same data and iterator,
as the `eval` of a source type in the [RML algebra](https://arxiv.org/abs/2503.10385) is a function to a sequence (Definition 4).

The logical source numbers the records in that order, and a blank node map without expression uses that number to identify a record.
Each normalized triples map of a mapping reads the data on its own, so the numbers have to agree between reads.

If an actor breaks this, or the data or its order changes between reads, as a query without `ORDER BY` may do,
only those blank nodes go wrong:
the triples of one record can get several blank nodes, or the triples of different records one.
All other terms are generated from values, and stay correct.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/bus-resolve-mapping-source
```

## Usage

## Bus usage

* **Context**: `"https://linkedsoftwaredependencies.org/bundles/npm/@comunica/bus-resolve-mapping-source/^0.0.0/components/context.jsonld"`
* **Bus name**: `ActorResolveMappingSource:_default_bus`

## Creating actors on this bus

Actors extending [`ActorResolveMappingSource`](./lib/ActorResolveMappingSource.ts) are automatically subscribed to this bus.
