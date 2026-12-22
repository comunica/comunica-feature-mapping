# Comunica Merge Constructs Optimize Query Operation Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-optimize-query-operation-merge-constructs.svg)](https://www.npmjs.com/package/@comunica/actor-optimize-query-operation-merge-constructs)

An [Optimize Query Operation](https://github.com/comunica/comunica/tree/master/packages/bus-optimize-query-operation) actor
that merges the constructs of a union that give quads of the same subject from the same records,
such as those of the predicate-object maps of a triples map, so that each record gives one solution instead of one per construct.

The references of the subject stay required, and the other ones of each construct become a group of the merged `SOURCE`
([definition](https://github.com/comunica/comunica-feature-mapping/blob/main/packages/traqula-algebra-rml-alpha/algebra-equivalence.md#2-the-source-operation)).
Each construct thus gives the same quads, and generates terms for the same records, so the same data errors occur:

```text
CONSTRUCT { ?s ex:name ?b } WHERE { SOURCE "people.csv" { ?a "id" . ?b "name" . } BIND(to-iri(?a) AS ?s) }
CONSTRUCT { ?s ex:age ?b } WHERE { SOURCE "people.csv" { ?a "id" . ?b "age" . } BIND(to-iri(?a) AS ?s) }
```

becomes

```text
CONSTRUCT { ?s ex:name ?b . ?s ex:age ?b0 }
WHERE { SOURCE "people.csv" { ?a "id" . GROUP { ?b "name" . } GROUP { ?b0 "age" . } } BIND(to-iri(?a) AS ?s) }
```

A construct is only merged if its input is a chain of binds over a `SOURCE`, so not if it joins or has a filter on its graph.
The references of a group must be single-valued, as declared by their reference formulation:
the values of several groups would otherwise be combined.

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
