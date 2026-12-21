# Comunica Apply Reference Facts Optimize Query Operation Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-optimize-query-operation-apply-reference-facts.svg)](https://www.npmjs.com/package/@comunica/actor-optimize-query-operation-apply-reference-facts)

An [Optimize Query Operation](https://github.com/comunica/comunica/tree/master/packages/bus-optimize-query-operation) actor
that simplifies the `SOURCE` operations of an operation, and the expressions over their values,
by what the reference formulations declare about their references and by what the term generators of a mapping give, one fact per step.

The actor knows nothing about a reference formulation itself.
It asks the resolver of a reference formulation, from the [Resolve Mapping Source bus](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/bus-resolve-mapping-source),
for what it declares about every value of a reference.
The term generators `to-iri`, `to-literal` and `to-langstr` share their rules with `@comunica/utils-mapping`,
which reads their calls as a `TermGenerator`: fixed text, and variables whose string values it inserts.

A referencing object map that joins `people.csv` with itself on the column `city` is lowered into:

```text
Join( SOURCE[people.csv](?a0 ← id, ?a1 ← city)   BIND(to-literal(xsd:string, ?a1) AS ?key),
      SOURCE[people.csv](?a2 ← city, ?a3 ← city) BIND(to-literal(xsd:string, ?a3) AS ?key) )
```

The actor attaches what each resolver declares to the metadata of the `SOURCE` operations, which transformations keep,
so that every analysis reads the facts, and then simplifies in two traversals:

| Traversal | Fact | Owner | Result |
|---|---|---|---|
| `readSingleValuedReferencesOnce`, over the `SOURCE` operations | A record has at most one value for the reference, so a `SOURCE` operation reads it once and binds its other variables of it to copies. | the resolver: `isSingleValued` | `SOURCE(?a2 ← city) BIND(?a2 AS ?a3)` |
| `simplifyStringValues`, over the `BIND`s and `FILTER`s | A `to-literal` of `xsd:string` is `STR`: `to-literal(xsd:string, ?x)` is `STR(?x)`. | `TermGenerator` | `BIND(STR(?a1) AS ?key)` and `BIND(STR(?a3) AS ?key)` |
| | Every value is an `xsd:string` literal, which is its own string value: `sameTerm(?x, STR(?x))`. | the resolver: `naturalDatatypes` | `BIND(?a1 AS ?key)` and `BIND(?a3 AS ?key)` |

Each step holds wherever the operation is, so the actor can run after other optimizers, such as the unfolding of views.
The second traversal only replaces a `to-literal` of one varying part, a variable or an opaque part such as `UCASE(?x)`:
a call of more parts would only become the `STR` of a concatenation, and stays readable as a term generator.
It reads where a `BIND` or `FILTER` is known to read an `xsd:string` literal through `getKnownBindings` of `@comunica/utils-mapping`,
which follows the `SOURCE` operations and the copies of their variables.
[`@comunica/actor-optimize-query-operation-equate-parts-of-join-keys`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-optimize-query-operation-equate-parts-of-join-keys)
runs before it, so that it also simplifies the parts of a join key of a template that that actor binds.

The join keys are then bound by copies of the variables of `city`, so
[`@comunica/actor-optimize-query-operation-eliminate-redundant-self-joins`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-optimize-query-operation-eliminate-redundant-self-joins)
can drop the second operand, without knowing of CSV or of `to-literal`.

A fact that is not declared only costs its simplification.
JSONPath declares four natural datatypes and no single-valued reference, so only the `to-literal` becomes `STR` for it: its join keys stay `STR(?x)`, as the number `1` and the string `"1"` join.
A reference formulation that no actor supports declares nothing, and fails when its data is read.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-optimize-query-operation-apply-reference-facts
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-optimize-query-operation-apply-reference-facts/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:optimize-query-operation/actors#apply-reference-facts",
      "@type": "ActorOptimizeQueryOperationApplyReferenceFacts",
      "mediatorResolveMappingSource": { "@id": "urn:comunica:default:resolve-mapping-source/mediators#main" }
    }
  ]
}
```

### Config Parameters

* `mediatorResolveMappingSource`: A mediator over the [Resolve Mapping Source bus](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/bus-resolve-mapping-source), to ask reference formulations for what they declare.
