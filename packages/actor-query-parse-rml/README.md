# Comunica RML Query Parse Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-query-parse-rml.svg)](https://www.npmjs.com/package/@comunica/actor-query-parse-rml)

A [Query Parse](https://github.com/comunica/comunica/tree/master/packages/bus-query-parse) actor
that parses an [RML](https://w3id.org/rml/portal) mapping in any RDF serialization
into an operation that constructs the quads the mapping generates,
following the [RML algebra](https://arxiv.org/abs/2503.10385).

It handles queries with query format `{ language: 'rml', version: '1.0' }`, as
[`@comunica/materialize-rml`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/engines/materialize-rml) passes them.
The mapping is parsed as Turtle, unless the `KeysQueryParseMapping.mappingMediaType` context entry gives another media type.
Its base IRI is the `KeysInitQuery.baseIRI` context entry, as Comunica sets it for every query.
That entry is also the base IRI of the terms that triples maps without `rml:baseIRI` generate, which is `http://example.org/` without it, as RML-Core says.
Each graph of a mapping with named graphs, such as one in TriG (media type `application/trig`), is read as a mapping of its own.
Following [RML-IO](https://w3id.org/rml/io/spec), relative source paths are resolved against the current working directory by default, against an absolute path given as `rml:root`, or, for `rml:root rml:MappingDirectory`, against the `KeysQueryParseMapping.mappingDirectory` context entry of [`@comunica/utils-mapping`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/utils-mapping).

[RML-Core](https://w3id.org/rml/core/spec) is supported, with the choices that [the RML algebra](#the-rml-algebra) ends with.
A generated graph `rml:defaultGraph` is the default graph.
A mapping that uses any other property of the RML vocabulary is rejected.
The generated plan uses the functions of
[`@comunica/actor-function-factory-expression-mapping-to-iri`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/actor-function-factory-expression-mapping-to-iri),
[`@comunica/actor-function-factory-expression-mapping-to-langstr`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/actor-function-factory-expression-mapping-to-langstr),
[`@comunica/actor-function-factory-expression-mapping-to-literal`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/actor-function-factory-expression-mapping-to-literal),
[`@comunica/actor-function-factory-term-internal-blank-node`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/actor-function-factory-term-internal-blank-node) and
[`@comunica/actor-function-factory-term-mapping-iri-safe`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/actor-function-factory-term-mapping-iri-safe).

A mapping is translated into the RML algebra of the paper, which is then lowered into the SPARQL algebra of Comunica,
extended with the `SOURCE` operation of [`@comunica/utils-mapping`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/utils-mapping).
[`algebra-equivalence.md`](./algebra-equivalence.md) argues why that lowering is faithful.

The code has a directory per step:
[`lib/readRdf`](./lib/readRdf) reads and checks the mapping graph into a typed model of triples maps,
[`lib/toRmlAlgebra`](./lib/toRmlAlgebra) translates that model into the operators of [`lib/rmlAlgebra`](./lib/rmlAlgebra),
and [`lib/transformToSparql`](./lib/transformToSparql) lowers those into the SPARQL algebra with `rmlAlgebraTransformer`,
a `TransformerSubTyped` of `@traqula/core`, and optimizes its expressions.
`lib/readRdf`, `lib/toRmlAlgebra`, `lib/rmlAlgebra` and `lib/RmlVocabulary.ts` do not import Comunica, which a lint rule checks, as they are to become a package of [Traqula](https://github.com/comunica/traqula):
they only need `@rdfjs/types`, `@traqula/core`, `rdf-stores`, `rdf-string` and `relative-to-absolute-iri`.
`RmlMappingTranslator` runs these steps: it gives the constructs of a mapping (`translateConstructs`), which together give its quads,
with `SOURCE` operations that name their logical source.
`identifyMappingSources` then identifies those logical sources as query sources, once per reference formulation and source,
and assigns each `SOURCE` operation to its query source in its metadata, where Comunica reads it.
This actor does both, and combines the constructs into a distinct union, which Comunica evaluates although SPARQL has no union of quads;
[`@comunica/actor-query-source-identify-rml`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/actor-query-source-identify-rml) does both, and uses the constructs as views.

The first two steps are built the way [Traqula](https://github.com/comunica/traqula) builds its algebra translation:
their rules call each other by name through an `IndirBuilder` of `@traqula/core`,
so `IndirBuilder.create(rmlToAlgebraBuilder).patchRule(...)` replaces a rule for every rule that uses it.
The rules starting with `read` (in `rmlReadBuilder`) start from `readMapping`, and the rules starting with `translate` (in `rmlTranslateBuilder`) from `translateMapping`.
Only reading can fail, so a model can be inspected or changed before it is translated. `rmlToAlgebraBuilder` merges both builders, and its rule `readAndTranslateMapping` runs both steps.

> [!note]
> The rules of `rmlReadBuilder`, `rmlTranslateBuilder` and `rmlToAlgebraBuilder` are versioned like [Traqula](https://github.com/comunica/traqula#versioning):
> minor versions keep the name, signature and behavior of each rule,
> but can add rules or change how existing rules are implemented, such as which rules they call.
> This only affects projects that patch, delete or individually register rules.

RML templates are parsed by a Chevrotain grammar built with the `ParserBuilder` of `@traqula/core`, in [`lib/readRdf/RmlTemplate.ts`](./lib/readRdf/RmlTemplate.ts).

## The RML algebra

The translation follows the normalization (Appendix A) and Algorithms 1 to 3 of the paper, numbered as in its arXiv version (Algorithms 2 to 4 in the thesis), with these changes for RML-Core:

* Normalization does not rewrite the mapping graph with the update queries of Appendix A, but applies the same steps to the model that reading gives:
  reading takes steps 1 to 4, and the rule `normalizeTriplesMap` steps 5 and 6.
  Step 4 keeps the term type of the parent subject map, unlike Query 4.
  A referencing object map without join conditions on another logical source is rejected.
* A constant relation operator, Relation(A, I), gives the tuples I of terms over the attributes A. Algorithm 1 starts from the empty one over the quad attributes,
  which is the algebra of a mapping without quads, so that a union always has operands.
  A triples map without logical source, which only has constants, is evaluated once: its source operator is the constant relation with one tuple, without attributes,
  or with the position 0 of its only iteration.
* A source operator has an attribute per reference of each term, datatype, language, child or parent map, instead of one per reference (Algorithm 2).
  RML-Core evaluates each map on its own and combines all of their values,
  so two maps with the same multi-valued reference give every combination of its values, not only the pairs of equal values.
  ℙ is thus not injective, which Definition 6 allows. The references of one template still share their attribute, as its reference expressions are a set.
* An equijoin matches no ϵ, not even another ϵ, as an error matches nothing in RML-Core. The relations of a mapping have no ϵ in join attributes, so this changes none of their datasets.
* The extension functions also cover encoded templates (`iriSafe`, `uriSafe`), datatype and language maps (`toLiteral`, `toLangLiteral`), which a constant literal can have too,
  `rml:URI` (`toURI`, which checks for a valid URI of RFC 3986 where `toIRI` checks for a valid IRI of RFC 3987),
  and `rml:UnsafeIRI` and `rml:UnsafeURI` (`toUnsafeIRI`, which prepends the base IRI to a value without scheme, and checks nothing).
  They take literals of any datatype, as values have natural datatypes, and an invalid term is a data error that aborts the mapping, instead of ϵ:
  an invalid IRI or URI, an ill-formed language tag, or an ill-typed literal of a datatype map, for the datatypes that RML-Core validates.
* A reference-valued literal keeps its natural datatype (line 16 of Algorithm 3).
* A source operator only reads the references of the maps evaluated on its records (Algorithm 2 reads more, which drops records).
* Each side of a join is extended with the string value of its child or parent map, so that templates, constants and values of different datatypes join.
* A blank node map without expression gives `toRecordBNode(m, p, g)`, a fresh blank node per term map *m* and record position *p*,
  for which a source operator can bind an attribute to the position of each record. The identity *m* includes the triples map and the graph of the mapping, so triples maps that share the term map get blank nodes of their own.
* RML-Core scopes a blank node to its graph, so `toBNode(v, g)` and `toRecordBNode(m, p, g)` also take the graph *g* of the quad:
  a value or record has another blank node in each graph. The graph is therefore extended first, and not last as on lines 23 to 27 of Algorithm 1.
  A blank node that is a graph itself is in no graph, and takes `rml:defaultGraph`, so that a quad in the default graph can describe that graph.

Where RML-Core leaves a choice:
* An `rml:UnsafeIRI` or `rml:UnsafeURI` term is not checked. The [term generation rules](https://w3id.org/rml/core/spec#generated-rdf-term-of-a-term-map) of RML-Core ask for a valid IRI or URI,
  but its test case [RMLTC0027b](https://github.com/kg-construct/rml-core/tree/main/test-cases/RMLTC0027b-JSON) expects `<http://example.com/Person/Emily Smith>`.
* The `rml:termType` of a constant has no effect, as in RML-Core, also if it is not a term type.

## The lowering into SPARQL

`lowerRmlDataset` lowers each operator after its operands, literally.
The RDF dataset becomes two constructs per relation of the top union, one for the default graph and one for the other graphs,
so each logical source is read twice per normalized triples map ([#26](https://github.com/jitsedesmet/comunica-feature-rml/issues/26)).
`optimizeExpressions` then rewrites each function *f*, lowered as `<internal://rml-algebra/f>`, into the SPARQL and mapping functions that engines implement.
[`algebra-equivalence.md`](./algebra-equivalence.md) argues why both steps are faithful, and lists the rewrites.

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
      "mediatorQuerySourceIdentify": { "@id": "urn:comunica:default:query-source-identify/mediators#main" }
    }
  ]
}
```

### Config Parameters

* `mediatorRdfParse`: A mediator over the [RDF Parse bus](https://github.com/comunica/comunica/tree/master/packages/bus-rdf-parse).
* `mediatorQuerySourceIdentify`: A mediator over the [Query Source Identify bus](https://github.com/comunica/comunica/tree/master/packages/bus-query-source-identify).
