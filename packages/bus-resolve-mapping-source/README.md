# Comunica Bus Resolve Mapping Source

[![npm version](https://badge.fury.io/js/%40comunica%2Fbus-resolve-mapping-source.svg)](https://www.npmjs.com/package/@comunica/bus-resolve-mapping-source)

A comunica bus for evaluating the iterator and references of a mapping source on its data,
with one actor per reference formulation, such as CSV or JSONPath.

## Why a bus

The source operator of a mapping does work that is the same for every format, and work that depends on it:

* The logical source of [`@comunica/actor-query-source-identify-logical-source`](../actor-query-source-identify-logical-source) does the first:
  it determines the size of the data, dereferences the data once it is read, removes duplicate references,
  turns the values of each record into bindings (one per combination of values, unbound without a value), and reports metadata.
* An actor on this bus does the second: it splits the data into records with the iterator,
  evaluates the references, and gives the values their natural datatype.
  It can also estimate the number of records from the size of the data, before the data is fetched.

A format actor therefore needs no algebra, bindings or metadata, and is tested on plain streams.
It can only optimize with what the action carries: the data, the iterator and the references.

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
