# Comunica JSONPath Resolve Mapping Source Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-resolve-mapping-source-jsonpath.svg)](https://www.npmjs.com/package/@comunica/actor-resolve-mapping-source-jsonpath)

A [Resolve Mapping Source](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/bus-resolve-mapping-source) actor
that reads JSON data, where the iterator and the references are [RFC 9535 JSONPath](https://www.rfc-editor.org/rfc/rfc9535) queries.
They start with `$`, and an invalid query is rejected.
For example, the iterator `$.people[*]` selects the records of `{ "people": [ { "id": 1 }, { "id": 2 } ] }`, and the reference `$.id` their values.
Without an iterator, the whole document is the one record.

Its resolver declares the natural datatypes of JSON values for every reference: `xsd:string`, `xsd:boolean`, `xsd:integer` and `xsd:double`.
It declares a reference single-valued if it is a singular query, which only selects by names and indexes, such as `$.name`, but not `$.tags[*]`.

The [extensions of jsonpathly](https://github.com/atamano/jsonpathly#extension-operators) are also accepted,
such as the operator `in`, arithmetic, and unquoted names in brackets like `$[key-dash]`, which other RFC 9535 implementations reject.

A string is a plain literal, a boolean an `xsd:boolean`, and a number an `xsd:integer` or an `xsd:double`.
A `null` is no value, and a reference that selects an object or array is an error.
The whole document is read into memory, and the records are given in the order in which the iterator selects them.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-resolve-mapping-source-jsonpath
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-resolve-mapping-source-jsonpath/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:resolve-mapping-source/actors#jsonpath",
      "@type": "ActorResolveMappingSourceJsonPath"
    }
  ]
}
```
