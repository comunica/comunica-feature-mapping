# Comunica SPARQL JSON Resolve Mapping Source Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-resolve-mapping-source-sparql-json.svg)](https://www.npmjs.com/package/@comunica/actor-resolve-mapping-source-sparql-json)

A [Resolve Mapping Source](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/bus-resolve-mapping-source) actor
that reads [SPARQL JSON results](https://www.w3.org/TR/sparql11-results-json/), the reference formulation `formats:SPARQL_Results_JSON`,
such as those of a SPARQL endpoint to the query of its logical source.
Each solution is a record, and a reference is a variable name, such as `name` for `?name`.

A literal keeps its datatype or language, an IRI or blank node is the plain literal of its IRI or label,
an unbound variable is no value, and a triple term is an error.
The solutions are streamed in the order of the results, and the data is requested as `application/sparql-results+json`.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-resolve-mapping-source-sparql-json
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-resolve-mapping-source-sparql-json/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:resolve-mapping-source/actors#sparql-json",
      "@type": "ActorResolveMappingSourceSparqlJson"
    }
  ]
}
```
