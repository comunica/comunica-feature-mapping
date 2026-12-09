# Traqula RML algebra (alpha)

Translates an [RML](https://w3id.org/rml/portal) mapping into the [RML algebra](https://arxiv.org/abs/2503.10385) of Min Oo and Hartig,
and lowers that into SPARQL algebra, extended with one operation, `SOURCE`, which reads a logical source.
The result is a list of constructs, which together give the quads that the mapping generates.
[`algebra-equivalence.md`](./algebra-equivalence.md) argues why that lowering is faithful.

This package is meant to move to [Traqula](https://github.com/comunica/traqula), and depends on no query engine.
Its interfaces can still change.

## Usage

```typescript
import {
  createRmlAlgebraContext,
  lowerRmlDataset,
  MappingAlgebraFactory,
  rmlToAlgebraBuilder,
} from '@traqula/algebra-rml-alpha';

// The quads of the mapping, the factory of its terms, and optionally the base IRI and the directory of the mapping
const rmlAlgebra = rmlToAlgebraBuilder.build().readAndTranslateMapping(createRmlAlgebraContext({
  mappingQuads,
  dataFactory,
  baseIRI: 'http://example.org/',
  mappingDirectory: 'file:///mappings/',
}));
const constructs = lowerRmlDataset(rmlAlgebra, { dataFactory, algebraFactory: new MappingAlgebraFactory(dataFactory) });
```

The code has a directory per step:

* [`lib/readRdf`](./lib/readRdf) reads and checks the mapping graph into a typed model of triples maps.
* [`lib/toRmlAlgebra`](./lib/toRmlAlgebra) translates that model into the operators of [`lib/rmlAlgebra`](./lib/rmlAlgebra).
* [`lib/toSparqlAlgebra`](./lib/toSparqlAlgebra) lowers those into the SPARQL algebra.

The first two steps are written as rules that call each other by name, so that a rule can be replaced.
They start from the rules `readMapping` and `translateMapping`.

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
The RDF dataset becomes two constructs per relation of the top union, one for the default graph and one for the other graphs.
What it gives is SPARQL algebra as [`@traqula/algebra-transformations-1-2`](https://github.com/comunica/traqula/tree/main/packages/algebra-transformations-1-2) defines it,
which an engine has to extend in two ways to evaluate it:

* The `SOURCE` operation (`MappingSource`, of type `TypesMapping.MAPPING_SOURCE`) names a logical source, the references to evaluate on each of its records,
  and the variables to bind their values to. `MappingAlgebraFactory` is the factory of the SPARQL algebra with this operation.
* Each function *f* of the RML algebra is the function `<internal://rml-algebra/f>` (`getRmlAlgebraFunctionIri`),
  which an engine implements, or rewrites into functions of its own.

[`algebra-equivalence.md`](./algebra-equivalence.md) defines both, and argues why the lowering is faithful.

## Install

```bash
$ yarn add @traqula/algebra-rml-alpha
```
