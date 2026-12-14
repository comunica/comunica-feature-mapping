# Comunica SPARQL Logical Source Query Source Identify Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-query-source-identify-logical-source-sparql.svg)](https://www.npmjs.com/package/@comunica/actor-query-source-identify-logical-source-sparql)

A [Query Source Identify](https://github.com/comunica/comunica/tree/master/packages/bus-query-source-identify) actor
that identifies the logical sources with the reference formulation `formats:SPARQL_Results_JSON` or `formats:SPARQL_Results_CSV`,
and the source type `document` or `sparqlEndpoint`.
Their iterator is a SELECT query over the source, an RDF document or a SPARQL endpoint, of which each solution is a record.

Such a logical source is a view, like the mapping itself: a `SOURCE` operation over it unfolds into the query, under a bind per reference.
[`@comunica/actor-optimize-query-operation-unfold-view-sources`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-optimize-query-operation-unfold-view-sources)
does so while optimizing, so that the optimizations that follow and the query planning see the query too.
A `SOURCE` operation that is evaluated without that, such as one of a mapping that a path is evaluated over, is unfolded where it is evaluated.

As in a `SERVICE` clause, the source gets the whole unfolded operation if it accepts it, such as a SPARQL endpoint, which then also selects the values of the references.
Else it only gets the patterns, and the rest is evaluated here.
A document is identified as a plain file, so that it can not make itself an endpoint.
The query is over the source alone, so a SPARQL endpoint only gets the query, without a request for its description or a count.

A reference selects a string as the results format gives it, as in the RML test cases:

* In JSON, a reference is a field of the term of a variable: `name.value`, `name.type`, `name.datatype` or `name.xml:lang`.
* In CSV, a reference is a variable, such as `name` for `?name`, of which the value is an IRI or the lexical form of a literal.

A solution with no value for a reference is no record, like a record of any other reference formulation.
An unbound variable, an absent field, the value of a blank node, of which the label differs per read, and the value of a triple term are no value.
A reference that names no field or variable of the query is an error, and so is a blank node map without expression,
as that needs the position of a record, which a solution does not have.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-query-source-identify-logical-source-sparql
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-query-source-identify-logical-source-sparql/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:query-source-identify/actors#logical-source-sparql",
      "@type": "ActorQuerySourceIdentifyLogicalSourceSparql",
      "mediatorQueryParse": { "@id": "urn:comunica:default:query-parse/mediators#main" },
      "mediatorQuerySourceIdentify": { "@id": "urn:comunica:default:query-source-identify/mediators#main" },
      "mediatorQueryOperation": { "@id": "urn:comunica:default:query-operation/mediators#main" },
      "beforeActors": { "@id": "urn:comunica:default:query-source-identify/actors#logical-source" }
    }
  ]
}
```

It must come before the actor of the other logical sources, and that one before the hypermedia actor, as these also accept its sources.

### Config Parameters

* `mediatorQueryParse`: A mediator over the [Query Parse bus](https://github.com/comunica/comunica/tree/master/packages/bus-query-parse).
* `mediatorQuerySourceIdentify`: A mediator over the [Query Source Identify bus](https://github.com/comunica/comunica/tree/master/packages/bus-query-source-identify).
* `mediatorQueryOperation`: A mediator over the [Query Operation bus](https://github.com/comunica/comunica/tree/master/packages/bus-query-operation).
