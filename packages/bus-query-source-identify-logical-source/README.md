# Comunica Bus Query Source Identify Logical Source

[![npm version](https://badge.fury.io/js/%40comunica%2Fbus-query-source-identify-logical-source.svg)](https://www.npmjs.com/package/@comunica/bus-query-source-identify-logical-source)

A comunica bus for identifying the logical sources of mappings, with one actor per kind of logical source,
as the [Query Source Identify Hypermedia bus](https://github.com/comunica/comunica/tree/master/packages/bus-query-source-identify-hypermedia) of Comunica has one per kind of hypermedia source.
[`@comunica/actor-query-source-identify-logical-source`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-query-source-identify-logical-source)
publishes on it.

An actor gets an unidentified logical source, `IQuerySourceUnidentifiedLogicalSource` of [`@comunica/utils-mapping`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/utils-mapping),
and gives the query source that evaluates the `SOURCE` operations over it.
It passes its test for the source types in its `sourceTypes`, as far as `testLogicalSource` passes, which tests the rest, such as the reference formulation.
A logical source that no actor supports thus fails as "no configured actor supports source type X with reference formulation Y".

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/bus-query-source-identify-logical-source
```

## Bus usage

* **Context**: `"https://linkedsoftwaredependencies.org/bundles/npm/@comunica/bus-query-source-identify-logical-source/^0.0.0/components/context.jsonld"`
* **Bus name**: `ActorQuerySourceIdentifyLogicalSource:_default_bus`

## Creating actors on this bus

Actors extending `ActorQuerySourceIdentifyLogicalSource` are automatically subscribed to this bus.
