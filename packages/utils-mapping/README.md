# Comunica Mapping Utils

[![npm version](https://badge.fury.io/js/%40comunica%2Futils-mapping.svg)](https://www.npmjs.com/package/@comunica/utils-mapping)

Utilities shared by the Comunica mapping packages, which Comunica itself does not provide:

* `TypesMapping`: The types of the algebra operations that are specific to mappings.
* `MappingSource`, `MappingLogicalSource`, `MappingSourceReference`: The interfaces of the mapping source operation, the `SOURCE` operation of [`algebra-equivalence.md`](./algebra-equivalence.md#2-the-source-operation), which names its logical source.
* `isMappingSource`, `getLogicalSourceKey`: Recognizing a mapping source operation, and the key of the data that its logical source reads.
* `MappingAlgebraFactory`: A factory for the mapping source operation, and for filters on several conditions.
* `IQuerySourceUnidentifiedLogicalSource`, `QUERY_SOURCE_TYPE_LOGICAL_SOURCE`, `isQuerySourceUnidentifiedLogicalSource`:
  The description of the query source that a mapping source operation is assigned to.
* `IQuerySourceView`, `isQuerySourceView`: A query source whose quads are defined by operations over other sources.
* `QuerySourceBindingsOnly`: A query source that rejects construct, ask and update operations.
* `mapOperationVariables`: Renaming the variables of operations.
* `wrapPromisedBindingsStream`, `IBindingsStreamWithMetadata`: The stream of bindings that a query source is still preparing.
* `KeysQueryParseMapping`: The context keys of the RML query parser.
* `FUNCTION_INTERNAL_BLANK_NODE`, `FUNCTION_MAPPING_TO_IRI`, `FUNCTION_MAPPING_IRI_SAFE`, …:
  The names of the dedicated functions that the expressions of a mapping call, which start with `FUNCTION_MAPPING_PREFIX`, except for the blank node function.
* `encodeForIri`, `encodeForUri`: The encodings of referenced values in `rml:IRI` and `rml:URI` templates.
* `IRI_VALUE_ENCODINGS`, `IriValueEncoding`: The encodings that `<internal://mapping/to-iri>` takes, by name: how each encodes referenced values,
  and if it checks the result as an IRI or a URI.

## The translation of RML mappings

[`lib/rml`](./lib/rml) translates an [RML](https://w3id.org/rml/portal) mapping into the [RML algebra](https://arxiv.org/abs/2503.10385) of Min Oo and Hartig,
and lowers that into the SPARQL algebra of Comunica, extended with the `SOURCE` operation.
The result is a list of constructs, which together give the quads that the mapping generates.
[`algebra-equivalence.md`](./algebra-equivalence.md) argues why that lowering is faithful.

The code has a directory per step:

* [`lib/rml/readRdf`](./lib/rml/readRdf) reads and checks the mapping graph into a typed model of triples maps.
* [`lib/rml/toRmlAlgebra`](./lib/rml/toRmlAlgebra) translates that model into the operators of [`lib/rml/rmlAlgebra`](./lib/rml/rmlAlgebra).
* [`lib/rml/transformToSparql`](./lib/rml/transformToSparql) lowers those into the SPARQL algebra, and rewrites their functions.

The first two steps are written as rules that call each other by name, so that a rule can be replaced.
They start from the rules `readMapping` and `translateMapping`.

`RmlMappingTranslator` runs these steps: it gives the constructs of a mapping (`translateConstructs`),
with `SOURCE` operations that name their logical source.
`identifyMappingSources` of [`@comunica/actor-query-source-identify-logical-source`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/actor-query-source-identify-logical-source)
then identifies those logical sources as query sources, and assigns each `SOURCE` operation to its query source.
[`@comunica/actor-query-parse-rml`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/actor-query-parse-rml) does both for a mapping that is a query,
and [`@comunica/actor-query-source-identify-rml`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/actor-query-source-identify-rml) for a mapping that is a query source.

## The RML algebra

The translation follows the normalization (Appendix A) and Algorithms 1 to 3 of the paper, with these changes for RML-Core:

* Normalization does not rewrite the mapping graph with the update queries of Appendix A, but applies the same steps to the model that reading gives:
  reading takes steps 1 to 4, and the translation steps 5 and 6.
  Step 4 keeps the term type of the parent subject map, unlike Query 4.
  A referencing object map without join conditions on another logical source is rejected.
* A constant relation operator, Relation(A, I), gives the tuples I of terms over the attributes A.
  The empty one over the quad attributes is the algebra of a mapping without quads, so that a union always has operands.
  A triples map without logical source, which only has constants, is evaluated once: its source operator is the constant relation with one tuple.
* A source operator has an attribute per reference of each term, datatype, language, child or parent map, instead of one per reference (Algorithm 2).
  RML-Core evaluates each map on its own and combines all of their values,
  so two maps with the same multi-valued reference give every combination of its values, not only the pairs of equal values.
  The references of one template still share their attribute.
* A source operator only reads the references of the maps evaluated on its records (Algorithm 2 reads more, which drops records).
* An equijoin matches no ϵ, not even another ϵ. The relations of a mapping have no ϵ in join attributes, so this changes none of their datasets.
* Each side of a join is extended with the string value of its child or parent map, so that templates, constants and values of different datatypes join.
* The extension functions also cover encoded templates (`iriSafe`, `uriSafe`), datatype and language maps (`toLiteral`, `toLangLiteral`), which a constant literal can have too,
  `rml:URI` (`toURI`, which checks for a valid URI where `toIRI` checks for a valid IRI),
  and `rml:UnsafeIRI` and `rml:UnsafeURI` (`toUnsafeIRI`, which prepends the base IRI to a value without scheme, and checks nothing).
  They take literals of any datatype, as values have natural datatypes.
* An invalid term is a data error that aborts the mapping, instead of ϵ:
  an invalid IRI or URI, an ill-formed language tag, or an ill-typed literal of a datatype map, for the datatypes that RML-Core validates.
* A reference-valued literal keeps its natural datatype (line 16 of Algorithm 3).
* A blank node map without expression gives `toRecordBNode(m, p, g)`, a fresh blank node per term map *m* and record position *p*,
  for which a source operator can bind an attribute to the position of each record.
  The identity *m* includes the triples map and the graph of the mapping, so triples maps that share the term map get blank nodes of their own.
* RML-Core scopes a blank node to its graph, so `toBNode(v, g)` and `toRecordBNode(m, p, g)` also take the graph *g* of the quad:
  a value or record has another blank node in each graph. The graph is therefore extended first, and not last as on lines 23 to 27 of Algorithm 1.
  A blank node that is a graph itself is in no graph, and takes `rml:defaultGraph`.

Where RML-Core leaves a choice:
* An `rml:UnsafeIRI` or `rml:UnsafeURI` term is not checked. The [term generation rules](https://w3id.org/rml/core/spec#generated-rdf-term-of-a-term-map) of RML-Core ask for a valid IRI or URI,
  but one of its [test cases](https://github.com/kg-construct/rml-core/tree/main/test-cases/RMLTC0027b-JSON) expects `<http://example.com/Person/Emily Smith>`.
* The `rml:termType` of a constant has no effect, as in RML-Core, also if it is not a term type.

## The lowering into SPARQL

`lowerRmlDataset` lowers the algebra one operator at a time.
The RDF dataset becomes two constructs per relation of the top union, one for the default graph and one for the other graphs,
so each logical source is read twice per normalized triples map ([#26](https://github.com/jitsedesmet/comunica-feature-rml/issues/26)).
`optimizeExpressions` then rewrites each function *f*, lowered as `<internal://rml-algebra/f>`, into the SPARQL and mapping functions that engines implement.
[`algebra-equivalence.md`](./algebra-equivalence.md) argues why both steps are faithful, and lists the rewrites.

## Install

```bash
$ yarn add @comunica/utils-mapping
```
