# Comunica Bus Resolve Mapping Source

[![npm version](https://badge.fury.io/js/%40comunica%2Fbus-resolve-mapping-source.svg)](https://www.npmjs.com/package/@comunica/bus-resolve-mapping-source)

A comunica bus for the resolvers of reference formulations, such as CSV or JSONPath, with one actor per reference formulation.

An actor gets the IRI of a reference formulation, and gives its resolver (`IMappingSourceResolver`), which does two things:

* `getReferenceFacts` gives what it declares about every value of a reference, without reading data.
* `resolveRecords` evaluates the iterator and references of a logical source on its data.

`resolveRecords` gets the data as a stream, the iterator and the references.
It gives a stream with the values of each record, as literals per reference.
For the references `id` and `name` on the CSV rows `1,Alice` and `2,` under the header `id,name`:

```typescript
{ id: [ "1" ], name: [ "Alice" ] }
{ id: [ "2" ] }
```

A resolver may read all data before it gives the first record.

## What a resolver declares about a reference

Whoever plans the operations of a mapping can not see the data, but can simplify them if it knows what a reference gives.
The resolver creates the values, so it is the one to say (`IMappingReferenceFacts`):

| Fact | Meaning | CSV | JSONPath |
|---|---|---|---|
| `isSingleValued` | A record has at most one value for the reference. | yes: a row has one cell per column | for a singular query: `$.name`, but not `$.tags[*]`, which selects several |
| `naturalDatatypes` | Every value is a well-typed literal of one of these natural datatypes. | `xsd:string` | `xsd:string`, `xsd:boolean`, `xsd:integer` and `xsd:double` |

Both are in one object, so that what a resolver declares can not drift from the values it gives.
A fact holds for any data, so it needs no identified source: the reference formulation and the reference of a `SOURCE` operation are enough.
A fact that is left out only costs its simplification.
[`@comunica/actor-optimize-query-operation-apply-reference-facts`](../actor-optimize-query-operation-apply-reference-facts) lists the simplifications.

## Why a bus

The source operator of a mapping does work that is the same for every format, and work that depends on the format:

* The logical source of [`@comunica/actor-query-source-identify-logical-source`](../actor-query-source-identify-logical-source) does the first.
  It dereferences the data and determines its size, removes duplicate references,
  turns the values of each record into bindings, and reports metadata.
  A record gives one binding per combination of its values, so none if a reference has no value.
* A resolver of this bus does the second.
  It splits the data into records with the iterator,
  evaluates the references, gives the values their natural datatype, and estimates the number of records.

A resolver therefore needs no algebra, bindings or metadata, and is tested on plain streams.
It can only optimize with what it is given: the data, the iterator and the references.

## The order of records

A resolver gives an entry for every record that the iterator selects, also for one without values.
The order of the entries is the same every time for the same data and iterator,
as the `eval` of a source type in the [RML algebra](https://arxiv.org/abs/2503.10385) is a function to a sequence (Definition 4).

The logical source numbers the records in that order, and a blank node map without expression uses that number to identify a record.
A query can read the data more than once, such as for a property path, so the numbers have to agree between reads.

If a resolver breaks this, or the data changes between reads, only those blank nodes go wrong:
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
