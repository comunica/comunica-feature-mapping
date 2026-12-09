# Comunica RML Query Parse Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-query-parse-rml.svg)](https://www.npmjs.com/package/@comunica/actor-query-parse-rml)

A [Query Parse](https://github.com/comunica/comunica/tree/master/packages/bus-query-parse) actor
that parses an [RML](https://w3id.org/rml/portal) mapping in any RDF serialization
into an operation that constructs the quads the mapping generates,
following the [RML algebra](https://arxiv.org/abs/2503.10385).

It handles queries with query format `{ language: 'rml', version: '1.0' }`, as
[`@comunica/materialize-rml`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/engines/materialize-rml) passes them.
The mapping is parsed as Turtle, unless the `KeysQueryParseMapping.mappingMediaType` context entry gives another media type.
Its own relative IRIs follow the base IRI of the parse action, such as the URL of the mapping, or else the `KeysInitQuery.baseIRI` context entry, as Comunica sets it for every query.
That entry is the base IRI of the terms that triples maps without `rml:baseIRI` generate, which is `http://example.org/` without it, as RML-Core says.
Each graph of a mapping with named graphs, such as one in TriG (media type `application/trig`), is read as a mapping of its own.
Following [RML-IO](https://w3id.org/rml/io/spec), relative source paths are resolved against the current working directory by default, against an absolute path given as `rml:root`, or, for `rml:root rml:MappingDirectory`, against the `KeysQueryParseMapping.mappingDirectory` context entry of [`@comunica/utils-mapping`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/utils-mapping).

[RML-Core](https://w3id.org/rml/core/spec) is supported, with the choices that [`@traqula/algebra-rml-alpha`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/traqula-algebra-rml-alpha#the-rml-algebra) lists.
A generated graph `rml:defaultGraph` is the default graph.
A mapping that uses any other property of the RML vocabulary is rejected.
The generated plan uses the functions of
[`@comunica/actor-function-factory-expression-mapping-to-iri`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/actor-function-factory-expression-mapping-to-iri),
[`@comunica/actor-function-factory-expression-mapping-to-langstr`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/actor-function-factory-expression-mapping-to-langstr),
[`@comunica/actor-function-factory-expression-mapping-to-literal`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/actor-function-factory-expression-mapping-to-literal),
[`@comunica/actor-function-factory-term-internal-blank-node`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/actor-function-factory-term-internal-blank-node) and
[`@comunica/actor-function-factory-term-mapping-iri-safe`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/actor-function-factory-term-mapping-iri-safe).

[`@traqula/algebra-rml-alpha`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/traqula-algebra-rml-alpha) translates the mapping into the RML algebra, and lowers that into constructs of SPARQL algebra with `SOURCE` operations.
Each logical source is read twice per normalized triples map, once for the default graph and once for the other graphs ([#26](https://github.com/jitsedesmet/comunica-feature-rml/issues/26)).
This actor rewrites the functions of the RML algebra in them into functions that Comunica implements, as listed below,
and combines them into a distinct union, which Comunica evaluates although SPARQL has no union of quads.
Their `SOURCE` operations name their logical source, and are evaluated by
[`@comunica/actor-query-operation-mapping-source`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/actor-query-operation-mapping-source).

Every other actor that needs a mapping translated, such as [`@comunica/actor-query-source-identify-rml`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/actor-query-source-identify-rml),
asks the Query Parse bus for it, so that another parser of mappings can take the place of this one.

## The rewrites of the functions

The lowering gives each function *f* of the RML algebra as `<internal://rml-algebra/f>`, a functional form that takes an argument that errors
([section 3 of `algebra-equivalence.md`](https://github.com/jitsedesmet/comunica-feature-rml/blob/main/packages/traqula-algebra-rml-alpha/algebra-equivalence.md#3-the-other-operators)).
`optimizeExpressions` rewrites these into the SPARQL and mapping functions that Comunica implements, which error when an argument does.
Such a rewrite is only correct for a strict function.
The paper does not ask that of a function, but every function that a translated mapping uses happens to be strict:
each gives ϵ unless its arguments are terms of the right kind.

| RML algebra | Rewritten |
|---|---|
| concat(v₁, …, vₙ) | `<internal://mapping/to-literal>(xsd:string, v₁, …, vₙ)` |
| iriSafe(v) | `<internal://mapping/iri-safe>(v)` |
| uriSafe(v) | `ENCODE_FOR_URI(STR(v))` |
| toLiteral(v, dt) | `<internal://mapping/to-literal>(dt, v)` |
| toLangLiteral(v, l) | `<internal://mapping/to-langstr>(l, v)` |
| toIRI(v, b) | `<internal://mapping/to-iri>(b, e, v)`, with e = `iri` if the references of v are all encoded with iriSafe, which it then does itself, and `unencoded-iri` otherwise |
| toURI(v, b) | `<internal://mapping/to-iri>(b, e, v)`, with e = `uri` if the references of v are all encoded with uriSafe, and `unencoded-uri` otherwise |
| toUnsafeIRI(v, b) | `<internal://mapping/to-iri>(b, "unsafe", v)` |
| toBNode(v, g) | `<internal://blank>("σ", v, g)` |
| toRecordBNode(m, p, g) | `<internal://blank>("σ", m, p, g)` |

A value v that is itself a concatenation is passed as its parts, except to `<internal://blank>`.

**Blank nodes.** Algorithm 1 takes an injective function from strings to blank nodes as input, which `toBNode` applies.
Here that function is `<internal://blank>`, which is injective on all of its arguments:
the scope σ of the mapping, which keeps apart the blank nodes of two mappings in one query,
the value v, and the graph g of the quad, as RML-Core scopes a blank node to its graph.
A blank node map without expression has no value, so `toRecordBNode` takes the identity m of the term map and the position p of the record instead.

**Data errors.** The functions of Comunica follow RML-Core: an invalid term, such as an invalid IRI or an ill-formed language tag, stops the run
([section 5 of `algebra-equivalence.md`](https://github.com/jitsedesmet/comunica-feature-rml/blob/main/packages/traqula-algebra-rml-alpha/algebra-equivalence.md#5-errors-that-stop-the-mapping)).

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-query-parse-rml
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-query-parse-rml/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:query-parse/actors#rml",
      "@type": "ActorQueryParseRml",
      "mediatorRdfParse": { "@id": "urn:comunica:default:rdf-parse/mediators#parse" }
    }
  ]
}
```

### Config Parameters

* `mediatorRdfParse`: A mediator over the [RDF Parse bus](https://github.com/comunica/comunica/tree/master/packages/bus-rdf-parse).
