# Comunica RML Query Parse Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-query-parse-rml.svg)](https://www.npmjs.com/package/@comunica/actor-query-parse-rml)

A [Query Parse](https://github.com/comunica/comunica/tree/master/packages/bus-query-parse) actor
that parses an [RML](https://w3id.org/rml/portal) mapping in any RDF serialization
into an operation that constructs the quads the mapping generates,
following the [RML algebra](https://arxiv.org/abs/2503.10385).

It handles queries in the language `rml`, with the query format `{ language: 'rml', version: '1.0' }`.
Every actor that needs a mapping translated asks the Query Parse bus for it, so that another parser of mappings can take the place of this one.
[`@comunica/materialize-rml`](https://github.com/comunica/comunica-feature-mapping/tree/main/engines/materialize-rml)
and [`@comunica/actor-query-source-identify-rml`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-query-source-identify-rml) do so.

The actor reads these optional context entries, with `KeysQueryParseMapping` of [`@comunica/utils-mapping`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/utils-mapping):

* `KeysQueryParseMapping.mappingMediaType`: The media type of the mapping, which is `text/turtle` by default.
* `KeysInitQuery.baseIRI`: The IRI that is prepended to generated relative IRIs, for triples maps without `rml:baseIRI`.
  It is `http://example.org/` by default.
  The relative IRIs of the mapping document itself follow the base IRI of the parse action, such as the URL of the mapping, or else this entry.
* `KeysQueryParseMapping.mappingDirectory`: The IRI that source paths with `rml:root rml:MappingDirectory` are resolved against.
  Without it, those paths are relative to the current working directory, like the paths without `rml:root`.
  A path with a literal `rml:root` is relative to that root ([RML-IO](https://w3id.org/rml/io/spec)).
* `KeysQueryParseMapping.blankNodeScope`: The scope of the generated blank nodes, which is empty by default.
  Mappings with the same scope generate the same blank node for the same value.

[RML-Core](https://w3id.org/rml/core/spec) is supported, with the choices that [`@traqula/algebra-rml-alpha`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/traqula-algebra-rml-alpha#the-rml-algebra) lists.
A mapping that uses any other property of the RML vocabulary is rejected.
Each graph of a mapping with named graphs, such as one in TriG (media type `application/trig`), is read as a mapping of its own.
A generated graph `rml:defaultGraph` is the default graph.

The actor works in these steps:

1. [`@traqula/algebra-rml-alpha`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/traqula-algebra-rml-alpha) translates the mapping into the RML algebra,
   and lowers that into constructs of SPARQL algebra with `SOURCE` operations.
   Each normalized triples map gives two constructs, one for the default graph and one for the other graphs,
   so its logical source is read twice ([#26](https://github.com/comunica/comunica-feature-mapping/issues/26)).
2. `optimizeExpressions` rewrites the functions of the RML algebra in the constructs into functions that Comunica implements, as listed below.
3. The constructs are simplified by facts that their owners declare, one fact per step, as described below.
4. The constructs are combined into a distinct union, which Comunica evaluates although SPARQL has no union of quads.

A `SOURCE` operation only names its logical source, and is evaluated by
[`@comunica/actor-query-operation-mapping-source`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-query-operation-mapping-source).
The resulting operation uses the functions of
[`@comunica/actor-function-factory-expression-mapping-to-iri`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-function-factory-expression-mapping-to-iri),
[`@comunica/actor-function-factory-expression-mapping-to-langstr`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-function-factory-expression-mapping-to-langstr),
[`@comunica/actor-function-factory-expression-mapping-to-literal`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-function-factory-expression-mapping-to-literal),
[`@comunica/actor-function-factory-term-internal-blank-node`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-function-factory-term-internal-blank-node) and
[`@comunica/actor-function-factory-term-mapping-iri-safe`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-function-factory-term-mapping-iri-safe).

## The simplifications by declared facts

The actor knows nothing about a reference formulation or a function itself. It asks their owners:

* the resolver of a reference formulation, from the [Resolve Mapping Source bus](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/bus-resolve-mapping-source),
  for what holds for every value of a reference;
* a function, from the [Function Factory bus](https://github.com/comunica/comunica/tree/master/packages/bus-function-factory),
  for simpler expressions of calls of itself (`ISimplifiableExpressionFunction` of `@comunica/utils-mapping`).

The term generators `to-iri`, `to-literal` and `to-langstr` share their rules with `@comunica/utils-mapping`,
which reads their calls as a `TermGenerator`: fixed text and the parts that a solution fills.

Each step uses one fact. A referencing object map that joins `people.csv` with itself on the column `city` is lowered into:

```text
Join( SOURCE[people.csv](?a0 ← id, ?a1 ← city)   BIND(to-literal(xsd:string, ?a1) AS ?key),
      SOURCE[people.csv](?a2 ← city, ?a3 ← city) BIND(to-literal(xsd:string, ?a3) AS ?key) )
```

| Step | Fact | Declared by | Result |
|---|---|---|---|
| `shareSingleValuedReferenceVariables` | A record has at most one value for the reference, so variables that read it are the same. | the resolver: `isSingleValued` | `SOURCE(?a2 ← city) BIND(to-literal(xsd:string, ?a2) AS ?key)` |
| `simplifyFunctionCalls` | An `xsd:string` of one part is the string value of that part. | the function: `to-literal(xsd:string, ?x)` is `STR(?x)` | `BIND(STR(?a1) AS ?key)` and `BIND(STR(?a2) AS ?key)` |
| `equatePartsOfJoinKeys` | Two join keys of term generators with the same fixed text, whose value splits in one way, are equal exactly if their parts are. | `TermGenerator`, which the functions share | nothing here, see below |
| `dropStringConversionsOfStrings` | Every value is an `xsd:string` literal, which is its own string value: `sameTerm(?x, STR(?x))`. | the resolver: `valueDatatype` | `BIND(?a1 AS ?key)` and `BIND(?a2 AS ?key)` |

The join keys are then copies of the joined values, so
[`@comunica/actor-optimize-query-operation-eliminate-redundant-self-joins`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-optimize-query-operation-eliminate-redundant-self-joins)
can drop the second operand, without knowing of CSV or of `to-literal`.

**Join keys that stay calls.** A join key of the template `city {city}` in both `rml:childMap` and `rml:parentMap` is no copy:
it stays `to-literal(xsd:string, "city ", ?a1)`.
As a term generator, that is an `xsd:string` of the text `city ` and one part, whose text is `STR(?a1)`.
Joining on two such keys is solving the word equation `"city " · X = "city " · Y`, which has the one solution `X = Y`.
`equatePartsOfJoinKeys` writes that solution into the plan, next to the key:

```text
Join( SOURCE(?a0 ← id, ?a1 ← city) BIND(to-literal(xsd:string, "city ", ?a1) AS ?key) BIND(STR(?a1) AS ?keyPart),
      SOURCE(?a2 ← city)           BIND(to-literal(xsd:string, "city ", ?a2) AS ?key) BIND(STR(?a2) AS ?keyPart) )
```

`dropStringConversionsOfStrings` then makes `?keyPart` a copy over CSV, so that the second operand is dropped as before.
The equation is solved by `pairPartsOfSameTerms` of `@comunica/utils-mapping`, which only answers when the answer is plain:
a key of the template `{city}-{id}` is kept, as `a-b-c` is `a` and `b-c`, or `a-b` and `c`.
A part of an `rml:IRI` template is bound as its encoded text, `iri-safe(?a1)`, which `/` and other reserved characters separate.
A part that is no reference, such as a nested call, is an opaque part, bound as its string value.

A fact that is not declared only costs a simplification.
JSONPath declares neither fact of a reference, so only the second step applies to it: its join keys stay `STR(?x)`, as the number `1` and the string `"1"` join.
A reference formulation that no actor supports declares nothing, and fails when its data is read.

## The rewrites of the functions

The lowering gives each function *f* of the RML algebra as `<internal://rml-algebra/f>`, a functional form that takes an argument that errors
([section 3 of `algebra-equivalence.md`](https://github.com/comunica/comunica-feature-mapping/blob/main/packages/traqula-algebra-rml-alpha/algebra-equivalence.md#3-the-other-operators)).
`optimizeExpressions` rewrites these into the SPARQL and mapping functions that Comunica implements, which error when an argument does.
Such a rewrite is only correct for a strict function.
The paper does not ask that of a function, but every function that a translated mapping uses is strict:
each gives ϵ unless its arguments are terms of the right kind.

| RML algebra | Rewritten |
|---|---|
| concat(v₁, …, vₙ) | `<internal://mapping/to-literal>(xsd:string, v₁, …, vₙ)` |
| iriSafe(v) | `<internal://mapping/iri-safe>(v)` |
| uriSafe(v) | `ENCODE_FOR_URI(STR(v))` |
| toLiteral(v, dt) | `<internal://mapping/to-literal>(dt, v)` |
| toLangLiteral(v, l) | `<internal://mapping/to-langstr>(l, v)` |
| toIRI(v, b) | `<internal://mapping/to-iri>(b, e, v)`, with the encoding e = `iri` or `unencoded-iri` |
| toURI(v, b) | `<internal://mapping/to-iri>(b, e, v)`, with the encoding e = `uri` or `unencoded-uri` |
| toUnsafeIRI(v, b) | `<internal://mapping/to-iri>(b, "unsafe", v)` |
| toBNode(v, g) | `<internal://blank>("σ", v, g)` |
| toRecordBNode(m, p, g) | `<internal://blank>("σ", m, p, g)` |

A value v that is itself a concatenation is passed as its parts, except to `<internal://blank>`.

**Encodings.** `<internal://mapping/to-iri>` encodes its arguments that are variables itself, if its encoding is `iri` or `uri`.
So toIRI gets the encoding `iri` if every reference in v is encoded with iriSafe, and those iriSafe calls are dropped.
Otherwise it gets `unencoded-iri`, and v is passed as it is.
toURI gets `uri` or `unencoded-uri` in the same way, for uriSafe.
For example, for the `rml:IRI` template `http://example.org/person/{id}` and the `rml:IRI` reference `homepage`:

```text
toIRI(concat("http://example.org/person/", iriSafe(a0)), "http://example.org/")
  → <internal://mapping/to-iri>("http://example.org/", "iri", "http://example.org/person/", ?a0)
toIRI(a1, "http://example.org/")
  → <internal://mapping/to-iri>("http://example.org/", "unencoded-iri", ?a1)
```

**Blank nodes.** Algorithm 1 takes an injective function from strings to blank nodes as input, which `toBNode` applies.
Here that function is `<internal://blank>`, which is injective on all of its arguments:

* the scope σ of the mapping (the `blankNodeScope` context entry), which keeps apart the blank nodes of two mappings in one query;
* the value v;
* the graph g of the quad, as RML-Core scopes a blank node to its graph.

A blank node map without expression has no value, so `toRecordBNode` takes the identity m of the term map and the position p of the record instead.

**Data errors.** The functions of Comunica follow RML-Core: an invalid term, such as an invalid IRI or an ill-formed language tag, stops the run
([section 5 of `algebra-equivalence.md`](https://github.com/comunica/comunica-feature-mapping/blob/main/packages/traqula-algebra-rml-alpha/algebra-equivalence.md#5-errors-that-stop-the-mapping)).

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
      "mediatorRdfParse": { "@id": "urn:comunica:default:rdf-parse/mediators#parse" },
      "mediatorResolveMappingSource": { "@id": "urn:comunica:default:resolve-mapping-source/mediators#main" },
      "mediatorFunctionFactory": { "@id": "urn:comunica:default:function-factory/mediators#main" }
    }
  ]
}
```

### Config Parameters

* `mediatorRdfParse`: A mediator over the [RDF Parse bus](https://github.com/comunica/comunica/tree/master/packages/bus-rdf-parse).
* `mediatorResolveMappingSource`: A mediator over the [Resolve Mapping Source bus](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/bus-resolve-mapping-source), to ask reference formulations for what they declare.
* `mediatorFunctionFactory`: A mediator over the [Function Factory bus](https://github.com/comunica/comunica/tree/master/packages/bus-function-factory), to ask functions for what they declare.
