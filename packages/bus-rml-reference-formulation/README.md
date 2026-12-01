# Comunica Bus RML Reference Formulation

[![npm version](https://badge.fury.io/js/%40comunica%2Fbus-rml-reference-formulation.svg)](https://www.npmjs.com/package/@comunica/bus-rml-reference-formulation)

A comunica bus for evaluating the iterator and references of an RML logical source on its data,
with one actor per reference formulation, such as CSV or JSONPath.

## Why a bus, and not one logical source actor per format

The source operator of RML does work that is the same for every format, and work that depends on it:

* [`@comunica/actor-query-operation-rml-logical-source`](../actor-query-operation-rml-logical-source) does the first:
  it dereferences the source and determines its size, removes duplicate references,
  turns the values of each record into bindings (one per combination of values, unbound without a value), and reports metadata.
* An actor on this bus does the second: it splits the data into records with the iterator,
  evaluates the references, gives the values their natural datatype, and estimates the number of records.

The bus composes both parts, as Comunica does for hypermedia sources, which
[`@comunica/actor-query-source-identify-hypermedia`](https://github.com/comunica/comunica/tree/master/packages/actor-query-source-identify-hypermedia)
delegates per source type to a bus, and for RDF documents, which dereferencing delegates per media type to the RDF parse bus.
A format actor therefore needs no algebra, bindings or metadata, and is tested on plain streams.

The alternative is equally idiomatic in Comunica: several `actor-query-operation-rml-logical-source-*` actors
on a shared base class, chosen by their test like the union and ordered union actors.
It would let a format build bindings in one step and push more of the operation into its parser.
The bus costs an extra package and mediator, an intermediate object and iterator stage per record,
and limits what a format can optimize to what the action carries: the data, the iterator and the references.
If that becomes a bottleneck, a per-format query operation actor can be added next to the generic one.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/bus-rml-reference-formulation
```

## Usage

## Bus usage

* **Context**: `"https://linkedsoftwaredependencies.org/bundles/npm/@comunica/bus-rml-reference-formulation/^0.0.0/components/context.jsonld"`
* **Bus name**: `ActorRmlReferenceFormulation:_default_bus`

## Creating actors on this bus

Actors extending [`ActorRmlReferenceFormulation`](./lib/ActorRmlReferenceFormulation.ts) are automatically subscribed to this bus.
