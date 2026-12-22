# Comunica Merge Constructs Optimize Query Operation Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-optimize-query-operation-merge-constructs.svg)](https://www.npmjs.com/package/@comunica/actor-optimize-query-operation-merge-constructs)

An [Optimize Query Operation](https://github.com/comunica/comunica/tree/master/packages/bus-optimize-query-operation) actor
that merges the constructs of a union that read the same records, such as those of the predicate-object maps of a triples map.
Each record then gives one solution instead of one per construct, and equal terms are generated once:

```text
CONSTRUCT { ?s ex:name ?b } WHERE { SOURCE "people.csv" { ?a "id" . ?b "name" . } BIND(to-iri(?a) AS ?s) }
CONSTRUCT { ?s ex:age ?b } WHERE { SOURCE "people.csv" { ?a "id" . ?b "age" . } BIND(to-iri(?a) AS ?s) }
```

becomes

```text
CONSTRUCT { ?s ex:name ?b . ?s ex:age ?b0 }
WHERE { SOURCE "people.csv" { ?a "id" . ?b "name" . ?b0 "age" . GROUP ?a ?b . GROUP ?a ?b0 . } BIND(to-iri(?a) AS ?s) }
```

A record only binds the references of a construct together, as a group
([definition](https://github.com/comunica/comunica-feature-mapping/blob/main/packages/traqula-algebra-rml-alpha/algebra-equivalence.md#2-the-source-operation)),
and each distinct term has variables of its own.
So each construct gives the same quads, and a term is only generated for a record that one of its constructs has a solution for,
which keeps the data errors the same.

Only constructs over binds of a `SOURCE` are merged, so none with a join or a filter,
and only if their references are single-valued, as the values of several references would otherwise be combined.
At most 250 constructs become one, as algebra transformers overflow the stack on deeply nested binds.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-optimize-query-operation-merge-constructs
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-optimize-query-operation-merge-constructs/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:optimize-query-operation/actors#merge-constructs",
      "@type": "ActorOptimizeQueryOperationMergeConstructs"
    }
  ]
}
```
