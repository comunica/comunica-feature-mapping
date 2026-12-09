# Comunica Mapping Utils

[![npm version](https://badge.fury.io/js/%40comunica%2Futils-mapping.svg)](https://www.npmjs.com/package/@comunica/utils-mapping)

Utilities shared by the Comunica mapping packages, which Comunica itself does not provide:

* `MappingSource`: The `SOURCE` operation of [`@traqula/algebra-rml-alpha`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/traqula-algebra-rml-alpha) as a Comunica operation, with metadata.
  `TypesMapping`, `MappingSourceReference`, `MappingAlgebraFactory`, `createConjunctiveFilter` and `WELL_FORMED_LANGUAGE_TAG` are those of that package.
* `isMappingSource`, `mapMappingSources`: Recognizing the mapping source operations within an operation, and replacing them.
* `IQuerySourceUnidentifiedLogicalSource`, `QUERY_SOURCE_TYPE_LOGICAL_SOURCE`, `isQuerySourceUnidentifiedLogicalSource`:
  The description of the query source that a mapping source operation is assigned to.
* `IQuerySourceView`, `isQuerySourceView`: A query source whose quads are defined by operations over other sources.
* `QuerySourceBindingsOnly`: A query source that rejects construct, ask and update operations.
* `mapOperationVariables`: Renaming the variables of operations.
* `wrapPromisedBindingsStream`, `IBindingsStreamWithMetadata`: The stream of bindings that a query source is still preparing.
* `KeysQueryParseMapping`: The context keys of the RML query parser.
* `RmlMappingTranslator`, `optimizeExpressions`: The translation of an RML mapping into operations that Comunica evaluates.
* `FUNCTION_INTERNAL_BLANK_NODE`, `FUNCTION_MAPPING_TO_IRI`, `FUNCTION_MAPPING_IRI_SAFE`, …:
  The names of the dedicated functions that the expressions of a mapping call, which start with `FUNCTION_MAPPING_PREFIX`, except for the blank node function.
* `encodeForIri`, `encodeForUri`: The encodings of referenced values in `rml:IRI` and `rml:URI` templates.
* `IRI_VALUE_ENCODINGS`, `IriValueEncoding`: The encodings that `<internal://mapping/to-iri>` takes, by name: how each encodes referenced values,
  and if it checks the result as an IRI or a URI.

## The translation of RML mappings

[`@traqula/algebra-rml-alpha`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/traqula-algebra-rml-alpha) translates an [RML](https://w3id.org/rml/portal) mapping into the [RML algebra](https://arxiv.org/abs/2503.10385),
and lowers that into SPARQL algebra with `SOURCE` operations. It does not depend on Comunica.
This package only adds what Comunica needs to evaluate the result:

* `RmlMappingTranslator` runs the translation with the entries of a Comunica context, and gives the constructs of a mapping (`translateConstructs`),
  with `SOURCE` operations that name their logical source. Each logical source is read twice per normalized triples map,
  once for the default graph and once for the other graphs ([#26](https://github.com/jitsedesmet/comunica-feature-rml/issues/26)).
* `optimizeExpressions` rewrites the functions of the RML algebra into functions that Comunica implements, as listed below.

[`@comunica/actor-query-operation-mapping-source`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/actor-query-operation-mapping-source)
evaluates a `SOURCE` operation: it has the logical source identified as a query source.
[`@comunica/actor-query-parse-rml`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/actor-query-parse-rml) translates a mapping that is a query,
and [`@comunica/actor-query-source-identify-rml`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/actor-query-source-identify-rml) a mapping that is a query source.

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

## Install

```bash
$ yarn add @comunica/utils-mapping
```
