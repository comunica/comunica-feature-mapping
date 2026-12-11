# Comunica SPARQL Resolve Mapping Source Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-resolve-mapping-source-sparql.svg)](https://www.npmjs.com/package/@comunica/actor-resolve-mapping-source-sparql)

A [Resolve Mapping Source](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/bus-resolve-mapping-source) actor
for the SPARQL results reference formulations, such as `formats:SPARQL_Results_JSON`.
The iterator is a SELECT query over the source, an RDF document or a SPARQL endpoint, which this engine evaluates as it evaluates a `SERVICE` clause:
it identifies the source, and sends it the whole query if the source accepts it, and else only its patterns.
The query is over that source alone, so a SPARQL endpoint only gets the query, without a request for its description or a count.
Each solution is a record, and a reference is a variable name, such as `name` for `?name`.

A literal keeps its datatype and language, except in `formats:SPARQL_Results_CSV`, an IRI is the plain literal of its IRI, and an unbound variable is no value.
A blank node or triple term is an error, as it has no value outside its results, and so is a reference to a variable that the query does not bind.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-resolve-mapping-source-sparql
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-resolve-mapping-source-sparql/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:resolve-mapping-source/actors#sparql",
      "@type": "ActorResolveMappingSourceSparql",
      "mediatorQueryParse": { "@id": "urn:comunica:default:query-parse/mediators#main" },
      "mediatorQuerySourceIdentify": { "@id": "urn:comunica:default:query-source-identify/mediators#main" },
      "mediatorQueryOperation": { "@id": "urn:comunica:default:query-operation/mediators#main" }
    }
  ]
}
```

### Config Parameters

* `mediatorQueryParse`: A mediator over the [Query Parse bus](https://github.com/comunica/comunica/tree/master/packages/bus-query-parse).
* `mediatorQuerySourceIdentify`: A mediator over the [Query Source Identify bus](https://github.com/comunica/comunica/tree/master/packages/bus-query-source-identify).
* `mediatorQueryOperation`: A mediator over the [Query Operation bus](https://github.com/comunica/comunica/tree/master/packages/bus-query-operation).
