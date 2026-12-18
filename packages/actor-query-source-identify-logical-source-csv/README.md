# Comunica CSV Logical Source Query Source Identify Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-query-source-identify-logical-source-csv.svg)](https://www.npmjs.com/package/@comunica/actor-query-source-identify-logical-source-csv)

A [Query Source Identify](https://github.com/comunica/comunica/tree/master/packages/bus-query-source-identify) actor
for the logical sources of CSV data, with reference formulation `rml:CSV`,
on [`@comunica/actor-abstract-logical-source`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-abstract-logical-source).
Each row is a record and a reference is a column name, and the records are given in the order of the rows.
The first row is the header, and a reference to a column that is not in it is an error.
An empty cell is no value, and empty rows are skipped.
CSV has no query language, so the logical source evaluates every filter itself.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-query-source-identify-logical-source-csv
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-query-source-identify-logical-source-csv/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:query-source-identify/actors#logical-source-csv",
      "@type": "ActorQuerySourceIdentifyLogicalSourceCsv",
      "mediatorDereference": { "@id": "urn:comunica:default:dereference/mediators#main" },
      "mediatorMergeBindingsContext": { "@id": "urn:comunica:default:merge-bindings-context/mediators#main" },
      "mediatorExpressionEvaluatorFactory": { "@id": "urn:comunica:default:expression-evaluator-factory/mediators#main" },
      "beforeActors": { "@id": "urn:comunica:default:query-source-identify/actors#hypermedia" }
    }
  ]
}
```

### Config Parameters

* `mediatorDereference`: A mediator over the [Dereference bus](https://github.com/comunica/comunica/tree/master/packages/bus-dereference).
* `mediatorMergeBindingsContext`: A mediator over the [Merge Bindings Context bus](https://github.com/comunica/comunica/tree/master/packages/bus-merge-bindings-context).
* `mediatorExpressionEvaluatorFactory`: A mediator over the [Expression Evaluator Factory bus](https://github.com/comunica/comunica/tree/master/packages/bus-expression-evaluator-factory).
* `beforeActors`: The hypermedia actor accepts any URL, so this actor must come before it, in engines that have it.
* `estimatedBytesPerRecord`: The assumed average size of a CSV row in bytes, to estimate the number of rows from the size of the data. Defaults to `100`.
