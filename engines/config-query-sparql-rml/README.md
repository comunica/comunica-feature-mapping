# Comunica Config SPARQL RML

[![npm version](https://badge.fury.io/js/%40comunica%2Fconfig-query-sparql-rml.svg)](https://www.npmjs.com/package/@comunica/config-query-sparql-rml)

Default configuration files for [Comunica SPARQL RML](https://github.com/comunica/comunica-feature-mapping/tree/main/engines/query-sparql-rml).
They add RML mappings as query sources to the default configuration of
[`@comunica/config-query-sparql`](https://github.com/comunica/comunica/tree/master/engines/config-query-sparql),
with the mapping actors of [`@comunica/config-materialize-rml`](https://github.com/comunica/comunica-feature-mapping/tree/main/engines/config-materialize-rml).

* `config/optimize-query-operation/actors.json` materializes what a query reads repeatedly from a mapping, and unfolds the other patterns over it, right after sources are assigned.
* `config/query-operation/override-extend.json` replaces the extend actor by one that evaluates a chain of `EXTEND` operations
  in groups of independent binds. The package depends on the replaced actor, as the override needs its definition.
* `config/query-source-identify/actors.json` identifies mappings and their logical sources before the hypermedia actor, which accepts any URL.
* `config/config-default.json` also imports the actor that dereferences local files, as mappings mostly read those.
  Logical sources can only be local files if their mapping is a local file itself.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/config-query-sparql-rml
```
