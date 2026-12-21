# Comunica Equate Parts Of Join Keys Optimize Query Operation Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-optimize-query-operation-equate-parts-of-join-keys.svg)](https://www.npmjs.com/package/@comunica/actor-optimize-query-operation-equate-parts-of-join-keys)

An [Optimize Query Operation](https://github.com/comunica/comunica/tree/master/packages/bus-optimize-query-operation) actor
that lets the operands of a join bind the parts of a join key that they generate with the same template,
where the keys are the same term exactly if those parts are, so that the operands also join on them.

A join key of the template `city {city}` in both `rml:childMap` and `rml:parentMap` stays a term generator:
`to-literal(xsd:string, "city ", ?a1)` is an `xsd:string` of the fixed text `city ` and one part, whose text is `STR(?a1)`.
Joining on two such keys is solving the word equation `"city " · X = "city " · Y`, which has the one solution `X = Y`.
The actor writes that solution into the plan, next to the key:

```text
Join( SOURCE(?a0 ← id, ?a1 ← city) BIND(to-literal(xsd:string, "city ", ?a1) AS ?key),
      SOURCE(?a2 ← city)           BIND(to-literal(xsd:string, "city ", ?a2) AS ?key) )
→
Join( SOURCE(?a0 ← id, ?a1 ← city) BIND(to-literal(xsd:string, "city ", ?a1) AS ?key) BIND(STR(?a1) AS ?keyPart),
      SOURCE(?a2 ← city)           BIND(to-literal(xsd:string, "city ", ?a2) AS ?key) BIND(STR(?a2) AS ?keyPart) )
```

[`@comunica/actor-optimize-query-operation-apply-reference-facts`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-optimize-query-operation-apply-reference-facts),
which runs after it, then makes `?keyPart` a copy over CSV, so that
[`@comunica/actor-optimize-query-operation-eliminate-redundant-self-joins`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-optimize-query-operation-eliminate-redundant-self-joins)
drops the second operand.

The equation is solved by `sameTermsHaveSameParts` of `@comunica/utils-mapping`, which only answers when the answer is plain:
a key of the template `{city}-{id}` is kept, as `a-b-c` is `a` and `b-c`, or `a-b` and `c`.
The join keys of a referencing object map are always `xsd:string` concatenations, so only a key of one reference splits in one way.
The check itself holds for any term generator: two `rml:IRI` templates `stop/{a}/{b}` split in one way, as their encoded parts never hold `/`.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-optimize-query-operation-equate-parts-of-join-keys
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-optimize-query-operation-equate-parts-of-join-keys/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:optimize-query-operation/actors#equate-parts-of-join-keys",
      "@type": "ActorOptimizeQueryOperationEquatePartsOfJoinKeys"
    }
  ]
}
```
