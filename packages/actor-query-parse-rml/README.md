# Comunica RML Query Parse Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-query-parse-rml.svg)](https://www.npmjs.com/package/@comunica/actor-query-parse-rml)

A [Query Parse](https://github.com/comunica/comunica/tree/master/packages/bus-query-parse) actor
that parses an [RML](https://w3id.org/rml/portal) mapping in any RDF serialization
into an operation that constructs the quads the mapping generates,
following the [RML algebra](https://arxiv.org/abs/2503.10385).

It handles queries with query format `{ language: 'rml', version: '1.0' }`, as
[`@comunica/materialize-rml`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/engines/materialize-rml) passes them.
The mapping is parsed as Turtle, unless the `KeysQueryParseMapping.mappingMediaType` context entry gives another media type.
Each graph of a mapping with named graphs, such as one in TriG (media type `application/trig`), is read as a mapping of its own.
Following [RML-IO](https://w3id.org/rml/io/spec), relative source paths are resolved against the current working directory by default, against an absolute path given as `rml:root`, or, for `rml:root rml:MappingDirectory`, against the `KeysQueryParseMapping.mappingDirectory` context entry of [`@comunica/utils-mapping`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/utils-mapping).

[RML-Core](https://w3id.org/rml/core/spec) is supported, except for blank nodes without template or reference.
A generated graph `rml:defaultGraph` is the default graph.
A mapping that uses any other property of the RML vocabulary is rejected.
The generated plan uses the functions of
[`@comunica/actor-function-factory-expression-mapping-to-iri`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/actor-function-factory-expression-mapping-to-iri) and
[`@comunica/actor-function-factory-term-internal-blank-node`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/actor-function-factory-term-internal-blank-node).

A mapping is translated in two steps:
the mapping is first translated into the RML algebra of the paper, which is then lowered into the SPARQL algebra of Comunica,
with the mapping source operation of [`@comunica/utils-mapping`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/utils-mapping) for its source operator.

The translation into the RML algebra is built the way [Traqula](https://github.com/comunica/traqula) builds its algebra translation:
the rules in [`lib/toAlgebra`](./lib/toAlgebra) call each other by name through an `IndirBuilder` of `@traqula/core`,
so `IndirBuilder.create(rmlToAlgebraBuilder).patchRule(...)` replaces a rule for every rule that uses it.
The rules starting with `read` (in `rmlReadBuilder`) read and check the mapping graph into a typed model of triples maps, starting from `readMapping`,
and the rules starting with `translate` (in `rmlTranslateBuilder`) normalize that model and translate it into the operators of [`lib/rmlAlgebra`](./lib/rmlAlgebra), starting from `translateMapping`.
Only reading can fail, so a model can be inspected or changed before it is translated. `rmlToAlgebraBuilder` merges both builders, and its rule `readAndTranslateMapping` runs both steps.

> [!note]
> The rules of `rmlReadBuilder`, `rmlTranslateBuilder` and `rmlToAlgebraBuilder` are versioned like [Traqula](https://github.com/comunica/traqula#versioning):
> minor versions keep the name, signature and behavior of each rule,
> but can add rules or change how existing rules are implemented, such as which rules they call.
> This only affects projects that patch, delete or individually register rules.

`lowerRmlAlgebra` in [`lib/toSparql`](./lib/toSparql) lowers the RML algebra with a `TransformerSubTyped` of `@traqula/core`,
one operator or extension function at a time, after its operands.
The lowering is literal: it reads a logical source once per normalized triples map, that is, per predicate-object map and graph map.
Rewriting the SPARQL algebra into a cheaper plan is left to optimizations of that algebra.

RML templates are parsed by a Chevrotain grammar built with the `ParserBuilder` of `@traqula/core`, in [`lib/RmlTemplate.ts`](./lib/RmlTemplate.ts).

## The RML algebra

The translation follows the normalization (Appendix A) and Algorithms 1 to 3 of the paper, with these changes for RML-Core:

* Union takes any number of relations; without any, it is the empty relation over the quad attributes, as ω_spog in Algorithm 1.
* The extension functions are those of the paper, extended for RML-Core: `concat` takes the lexical forms of literals of any datatype, as a value can have a natural datatype;
  `iriSafe` and `uriSafe` encode the referenced values of `rml:IRI` and `rml:URI` templates; `toLiteral` takes the datatype as an expression, for datatype maps;
  `toLangLiteral` generates language-tagged strings; and `toUnsafeIRI` generates `rml:UnsafeIRI` terms without validating them.
  Each function gives ϵ for ϵ. An invalid IRI, language tag or datatype is a data error that aborts the mapping, as RML-Core requires, instead of ϵ.
* A reference-valued literal keeps the natural datatype of its value, instead of `toLiteral(φ, xsd:string)` (line 16 of Algorithm 3).
* A template concatenates all its parts, and the paper's first part `(s₁, xsd:string)` (line 7 of Algorithm 3) is not special.
* Normalization step 4 replaces a referencing object map without join conditions by the parent subject map itself, which keeps its term type, unlike Query 4, which makes it an IRI.
  The model holds the logical source and subject map of the parent, so step 5 does not lose them through `rml:parentTriplesMap` (Query 5).
  A referencing object map without join conditions whose parent has another logical source is rejected, as RML-Core requires join conditions then.
* A source operator only reads the references of the maps that are evaluated on its records, unlike Algorithm 2, which also reads those of the other
  predicate-object maps of a parent triples map, and the parent maps of the join conditions that refer to it. As a source operator only gives the records
  with a value for each of its references, these drop records.
* Each side of a join is extended with the string value of its child or parent map, which EqJoin compares, instead of the attributes of the references (lines 13 to 17 of Algorithm 1),
  so that templates and constants join, and so do values of different datatypes. EqJoin does not match ϵ with ϵ.
* The default graph is the graph attribute `rml:defaultGraph`, as in Definition 3.

Not covered yet, as each needs a change outside this actor:
* `toIRI` resolves a relative IRI against the base IRI, as the `to-iri` function does, while the paper and RML-Core prepend the base IRI.
* `toBNode` takes no graph, so a blank node can be shared by two graphs, which RML-Core does not allow (Scope of Blank Nodes).
* A blank node map without expression needs an identity per record from the source operator (RMLTC0012e).

## The lowering into SPARQL

The operators are lowered one at a time, which is faithful because each step is:

* **Source** becomes the mapping source operation, which gives a solution per record and combination of referenced values.
  Unlike the source operator, it keeps a record without values for a reference, with its variable unbound.
  Both give the same quads, as every reference of a source operator is used by the expression of a quad attribute or of a join value,
  each function gives ϵ (an unbound variable) for ϵ, a construct does not instantiate a pattern with an unbound variable, and a join filters out unbound values.
* **Extend** becomes an extend, of which a SPARQL expression error, such as an unbound variable, leaves the variable unbound, as ϵ.
  Each function becomes the mapping function that computes it: `concat` and `toLiteral` `to-literal`, `toLangLiteral` `to-langstr`, `toBNode` `internal://blank`,
  `toIRI` with the `iriSafe` or `uriSafe` attributes of its value `to-iri` with that encoding, and `toUnsafeIRI` `IRI`, which resolves against the base IRI of the query instead of `rml:baseIRI` ([#12](https://github.com/jitsedesmet/comunica-feature-rml/issues/12)).
* **Project** and **Union** become a project and a union, which keep duplicates.
* **EqJoin** becomes a join of its operands, each filtered on its join attributes being bound. The right attribute of each pair gets the variable of the left one:
  as the operands have disjoint attributes, these are the only variables they share, so the join of SPARQL compares exactly the pairs.
* The **RDF dataset** of Definition 3 becomes a distinct construct with a pattern in the default graph and one in the named graph of the graph attribute,
  of which each solution only binds the one that its graph selects. A construct does not check term positions, which the reading does instead:
  it rejects term types and constants that a position does not allow.

The relations of the paper are sets, while SPARQL operations give bags. As each lowered operation gives, without duplicates, the relation of its operator,
the distinct on top gives the quads of the mapping.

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
