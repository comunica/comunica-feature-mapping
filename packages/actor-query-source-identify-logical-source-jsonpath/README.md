# Comunica JSONPath Logical Source Query Source Identify Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-query-source-identify-logical-source-jsonpath.svg)](https://www.npmjs.com/package/@comunica/actor-query-source-identify-logical-source-jsonpath)

A [Query Source Identify](https://github.com/comunica/comunica/tree/master/packages/bus-query-source-identify) actor
for the logical sources of JSON data, with reference formulation `rml:JSONPath`,
on [`@comunica/actor-abstract-logical-source`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-abstract-logical-source).
The iterator and the references are [RFC 9535 JSONPath](https://www.rfc-editor.org/rfc/rfc9535) queries.
They start with `$`, and an invalid query is rejected.
For example, the iterator `$.people[*]` selects the records of `{ "people": [ { "id": 1 }, { "id": 2 } ] }`, and the reference `$.id` their values.
Without an iterator, the whole document is the one record.

The [extensions of jsonpathly](https://github.com/atamano/jsonpathly#extension-operators) are also accepted,
such as the operator `in`, arithmetic, and unquoted names in brackets like `$[key-dash]`, which other RFC 9535 implementations reject.

A string is a plain literal, a boolean an `xsd:boolean`, and a number an `xsd:integer` or an `xsd:double`.
A `null` is no value, and a reference that selects an object or array is an error.
The whole document is read into memory, and the records are given in the order in which the iterator selects them.

## Filter pushdown

A condition `sameTerm(STR(?v), "s")` becomes a filter selector on the JSON values whose literal has string value `s`,
such as `'2'` and `2` for `"2"`:

* If the reference of `?v` ends with a wildcard, the filter replaces it, which filters its values:
  `$.tags[*]` becomes `$.tags[?(@ == 'a')]`.
* Else, if the reference is singular and the iterator ends with a wildcard, the filter replaces that, which filters the records:
  `$[*]` becomes `$[?(@.type == '2' || @.type == 2)]`.
  This is not done for a `SOURCE` operation that binds the position of each record, as it would change the positions.

The logical source evaluates the other conditions itself.
A pushed condition drops values before they are converted, so a filtered object or array is no error.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-query-source-identify-logical-source-jsonpath
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-query-source-identify-logical-source-jsonpath/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:query-source-identify/actors#logical-source-jsonpath",
      "@type": "ActorQuerySourceIdentifyLogicalSourceJsonPath",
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
