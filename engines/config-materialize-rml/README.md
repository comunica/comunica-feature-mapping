# Comunica Config Materialize RML

[![npm version](https://badge.fury.io/js/%40comunica%2Fconfig-materialize-rml.svg)](https://www.npmjs.com/package/@comunica/config-materialize-rml)

Default configuration files for [Comunica Materialize RML](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/engines/materialize-rml).
They configure only the actors that evaluate the plan of an RML mapping, reusing those of
[`@comunica/config-query-sparql`](https://github.com/comunica/comunica/tree/master/engines/config-query-sparql) where possible.

The RML logical source can not be evaluated with bindings substituted into it,
so `config/rdf-join/actors-inner.json` configures no bind join actors:
only the hash, symmetric hash and nested loop joins, and the actors for joins of zero, one or many entries.
The merge joins are left out too, as no operation of a plan reports the order of its results.

The HTTP mediator of `config/http/mediators.json` mediates over the default HTTP bus,
as the fallback bus of Comunica only has an actor for the Wayback Machine, which this engine does not use.

Nested extend operations are evaluated in a single pass by
[`@comunica/actor-query-operation-extend-chain`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/actor-query-operation-extend-chain),
which replaces the extend actor of Comunica.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/config-materialize-rml
```
