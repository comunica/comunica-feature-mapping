# Comunica Config Materialize RML

[![npm version](https://badge.fury.io/js/%40comunica%2Fconfig-materialize-rml.svg)](https://www.npmjs.com/package/@comunica/config-materialize-rml)

Default configuration files for [Comunica Materialize RML](https://github.com/comunica/comunica-feature-mapping/tree/main/engines/materialize-rml).
They configure only the actors that evaluate the plan of an RML mapping and the SPARQL queries of its logical sources, reusing those of
[`@comunica/config-query-sparql`](https://github.com/comunica/comunica/tree/master/engines/config-query-sparql) where possible.
`config/config-mapping.json` holds the actors that are specific to mappings, for other engines to import.
They need the hypermedia actor of Comunica, with which SPARQL logical sources identify their documents and endpoints,
and before which `config/query-source-identify/actors.json` tests logical sources, as it accepts any URL.

Three files take the place of files of `@comunica/config-query-sparql`:

* `config/rdf-join/actors-inner.json` only has the hash, symmetric hash and nested loop joins, and the actors for joins of zero, one or many entries.
  It has no bind joins, as the `SOURCE` operation can not be evaluated with bindings substituted into it.
  The optional joins, which include bind joins, only join within the SPARQL queries of logical sources, as a plan has no optional.
  It has no merge joins, as no operation of a plan reports the order of its results.
* `config/http/mediators.json` mediates over the default HTTP bus.
  The fallback bus of Comunica only has an actor for the Wayback Machine, which this engine does not use.
* `config/query-source-identify-hypermedia/actors.json` sends a SPARQL endpoint no COUNT queries,
  as the query of a logical source is evaluated as a whole, and not joined with those of other sources.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/config-materialize-rml
```
