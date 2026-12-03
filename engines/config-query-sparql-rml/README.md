# Comunica Config SPARQL RML

[![npm version](https://badge.fury.io/js/%40comunica%2Fconfig-query-sparql-rml.svg)](https://www.npmjs.com/package/@comunica/config-query-sparql-rml)

Default configuration files for [Comunica SPARQL RML](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/engines/query-sparql-rml).
They add RML mappings as query sources to the configuration of Comunica SPARQL 5.5: `config-default-v5-4-1.json` of
[`@comunica/config-query-sparql`](https://github.com/comunica/comunica/tree/master/engines/config-query-sparql),
with the mapping actors of [`@comunica/config-materialize-rml`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/engines/config-materialize-rml).

`config/optimize-query-operation/actors.json` unfolds the patterns over mappings right after sources are assigned,
and `config/query-source-identify/actors.json` identifies mappings and their logical sources before any other source.
Local files can be dereferenced, as mappings mostly read those, but only by the logical sources of a mapping that is a local file itself.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/config-query-sparql-rml
```
