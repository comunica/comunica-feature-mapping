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
Each graph of a mapping with named graphs, such as one in TriG (media type `application/trig`), is read as a mapping of its own.
Following [RML-IO](https://w3id.org/rml/io/spec), relative source paths are resolved against the current working directory by default, against an absolute path given as `rml:root`, or, for `rml:root rml:MappingDirectory`, against the `KeysQueryParseMapping.mappingDirectory` context entry of [`@comunica/utils-mapping`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/utils-mapping).

[RML-Core](https://w3id.org/rml/core/spec) is supported, except for blank nodes without template or reference.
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
[`algebra-equivalence.md`](../../algebra-equivalence.md) argues why that lowering is faithful.

The code has a directory per step:
[`lib/readRdf`](./lib/readRdf) reads and checks the mapping graph into a typed model of triples maps,
[`lib/toRmlAlgebra`](./lib/toRmlAlgebra) translates that model into the operators of [`lib/rmlAlgebra`](./lib/rmlAlgebra),
and [`lib/transformToSparql`](./lib/transformToSparql) lowers those into the SPARQL algebra with an `RmlAlgebraTransformer`, a `TransformerSubTyped` of `@traqula/core`, and optimizes its expressions.
`RmlMappingTranslator` runs these steps, and identifies the logical sources of the source operators as query sources between translating and lowering,
which the `SOURCE` operations of the plan are assigned to.
It gives either the distinct union of all constructs of a mapping (`translate`), as this actor does,
or the constructs themselves (`translateConstructs`), as [`@comunica/actor-query-source-identify-rml`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/actor-query-source-identify-rml) does.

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

The translation follows the normalization (Appendix A) and Algorithms 1 to 3 of the paper, with these changes for RML-Core:

* Normalization does not rewrite the mapping graph with the update queries of Appendix A, but applies the same steps to the model that reading gives:
  reading takes steps 1 to 4, and the rule `normalizeTriplesMap` steps 5 and 6.
  Step 4 keeps the term type of the parent subject map, unlike Query 4.
  A referencing object map without join conditions on another logical source is rejected.
* Union takes any number of relations, and none gives the empty relation over the quad attributes.
* An equijoin matches no ϵ, not even another ϵ, as an error matches nothing in RML-Core. The relations of a mapping have no ϵ in join attributes, so this changes none of their datasets.
* The extension functions also cover encoded templates (`iriSafe`, `uriSafe`), datatype and language maps (`toLiteral`, `toLangLiteral`) and `rml:UnsafeIRI` (`toUnsafeIRI`).
  They take literals of any datatype, as values have natural datatypes, and an invalid term is a data error that aborts the mapping, instead of ϵ.
* A reference-valued literal keeps its natural datatype (line 16 of Algorithm 3).
* A source operator only reads the references of the maps evaluated on its records (Algorithm 2 reads more, which drops records).
* Each side of a join is extended with the string value of its child or parent map, so that templates, constants and values of different datatypes join.

Not covered yet, as each needs a change outside this actor:
* `toIRI` resolves against the base IRI, while the paper and RML-Core prepend it.
* `toBNode` takes no graph, so a blank node can be shared by two graphs.
* A blank node map without expression needs a record identity from the source operator (RMLTC0012e).

## The lowering into SPARQL

The lowering is literal: it reads a logical source once per normalized triples map, and calls a function per function of the RML algebra.
It rejects an operator that is not defined on the attributes of its operands (`getRmlSchema`), such as an extend of an attribute that its input has.
Each operator is lowered after its operands, and is faithful on its own:

* **Source** becomes the `SOURCE` operation, which gives a solution per record and combination of the values of its references, as the source operator does.
* **Extend** becomes an extend, and each function *f* the SPARQL function `<internal://rml-algebra/f>`, with the same arguments.
  That function is a functional form, like `COALESCE`: it takes an argument that errors as ϵ, and errors where *f* gives ϵ.
* **Project** and **Union** become a project and a union.
* **EqJoin** extends the right operand with the value of each right attribute under the variable of its left attribute, and joins on those variables, which both operands must bind.
* The **RDF dataset** of Definition 3 becomes a construct per relation of the top union, with a quad pattern of the four quad attributes.
  An extend operator of a constant IRI or literal for a quad attribute moves into the pattern, which unfolding views needs.
  A construct may give quads that are not valid RDF, which the engine and the unfolding of views prune, as Definition 3 leaves out their tuples.
  A constant graph `rml:defaultGraph` becomes the default graph; any other graph attribute gets a construct per kind of graph, as no SPARQL expression gives the default graph.

The distinct on top of the union of the constructs gives each quad of the mapping once.

`optimizeExpressions` then rewrites the functions of the RML algebra into SPARQL functions and the dedicated functions of mappings (`<internal://mapping/…>` and `<internal://blank>`), which hold by the definitions of those functions:
`concat` becomes `to-literal` with datatype `xsd:string`, `iriSafe` `iri-safe`, `uriSafe` `ENCODE_FOR_URI`, `toLiteral` `to-literal`, `toLangLiteral` `to-langstr`,
`toBNode` `internal://blank` of the value prefixed with the scope of the `KeysQueryParseMapping.blankNodeScope` context entry,
`toIRI` `to-iri`, which encodes the attributes of an encoded template itself, and `toUnsafeIRI` `IRI`, which ignores `rml:baseIRI` ([#12](https://github.com/jitsedesmet/comunica-feature-rml/issues/12)).
These rewrites into strict functions hold because each of these functions gives ϵ if an argument is ϵ.
Another function keeps its IRI, so an engine needs a functional form with that IRI.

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
