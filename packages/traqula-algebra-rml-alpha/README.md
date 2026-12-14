# Traqula RML algebra (alpha)

Translates an [RML](https://w3id.org/rml/portal) mapping into the [RML algebra](https://arxiv.org/abs/2503.10385) of Min Oo and Hartig,
and lowers that into SPARQL algebra with one extra operation, `SOURCE`, which reads a logical source.
The result is a list of constructs, which together give the quads that the mapping generates.
[`algebra-equivalence.md`](./algebra-equivalence.md) argues why the lowering keeps the meaning of the RML algebra.

This package depends on no query engine, and is meant to move to [Traqula](https://github.com/comunica/traqula).
Its interfaces can still change.

## Usage

```typescript
import {
  createRmlAlgebraContext,
  lowerRmlDataset,
  MappingAlgebraFactory,
  rmlToAlgebraBuilder,
} from '@traqula/algebra-rml-alpha';

const rmlAlgebra = rmlToAlgebraBuilder.build().readAndTranslateMapping(createRmlAlgebraContext({
  mappingQuads,
  dataFactory,
  baseIRI: 'http://example.org/',
  mappingDirectory: 'file:///mappings/',
}));
const constructs = lowerRmlDataset(rmlAlgebra, { dataFactory, algebraFactory: new MappingAlgebraFactory(dataFactory) });
```

`baseIRI` and `mappingDirectory` are optional:

* `baseIRI` is prepended to generated relative IRIs, for triples maps without `rml:baseIRI`.
  It is `http://example.org/` by default.
* `mappingDirectory` is the IRI that source paths with the root `rml:MappingDirectory` are resolved against.

The path of a source depends on its root, following [RML-IO](https://w3id.org/rml/io/spec). Any other root is rejected.

| `rml:source` | Path of the data |
|---|---|
| `"people.csv"`, or `[ rml:path "people.csv" ]`, also with `rml:root rml:CurrentWorkingDirectory` | `people.csv`, for whoever reads it to resolve against the current working directory |
| `[ rml:path "people.csv" ; rml:root "/data" ]` | `/data/people.csv` |
| `[ rml:path "people.csv" ; rml:root rml:MappingDirectory ]` | `file:///mappings/people.csv` with the `mappingDirectory` above, and `people.csv` without one |

The `sourceType` of a logical source says how its data is accessed. It is a string, like the type of an operation:
this package reads the source types of `RmlAlgebra.SourceTypes` from mappings, and engines can support others.
A source with an `sd:endpoint` of the [SPARQL Service Description](https://www.w3.org/TR/sparql11-service-description/) is a SPARQL endpoint (`sparqlEndpoint`), and any other source a document (`document`).
With a SPARQL results format of [RML-IO](https://w3id.org/rml/io/spec) as reference formulation, such as `formats:SPARQL_Results_JSON`, the iterator is a SELECT query over the source,
an RDF document or a SPARQL endpoint, and a reference selects a value in a solution as the format gives it,
such as `name.value` in JSON, as in the [RML-Core test cases](https://w3id.org/rml/core/test-cases), and `name` in CSV, as in the [RML-IO test cases](https://w3id.org/rml/io/test-cases).
A SPARQL endpoint needs a SPARQL results format, which is `formats:SPARQL_Results_JSON` by default:

```turtle
ex:PersonMap rml:logicalSource [
    rml:source [ a sd:Service ; sd:endpoint <http://example.org/sparql> ] ;
    rml:iterator "SELECT ?person ?name WHERE { ?person <http://xmlns.com/foaf/0.1/name> ?name }"
  ] ;
  rml:subjectMap [ rml:reference "person.value" ] ;
  rml:predicateObjectMap [ rml:predicate ex:name ; rml:objectMap [ rml:reference "name.value" ] ] .
```

The code has a directory per step:

* [`lib/readRdf`](./lib/readRdf) reads the mapping graph into a typed model of triples maps, and checks it.
* [`lib/toRmlAlgebra`](./lib/toRmlAlgebra) translates that model into the operators of [`lib/rmlAlgebra`](./lib/rmlAlgebra).
* [`lib/toSparqlAlgebra`](./lib/toSparqlAlgebra) lowers those operators into SPARQL algebra.

The first two steps are written as rules that call each other by name, so that a rule can be replaced.
They start from the rules `readMapping` and `translateMapping`.

## The RML algebra

The translation follows the normalization (Appendix A) and Algorithms 1 to 3 of the paper.
For example, this mapping:

```turtle
ex:PersonMap rml:logicalSource [ rml:source "people.csv" ] ;
  rml:subjectMap [ rml:template "http://example.org/person/{id}" ] ;
  rml:predicateObjectMap [ rml:predicate ex:name ; rml:objectMap [ rml:reference "name" ] ] .
```

translates into a union with one relation, as it has one normalized triples map:

```text
Union(
  Project[subject, predicate, object, graph](
    Extend[object ← a1](
      Extend[predicate ← ex:name](
        Extend[subject ← toIRI(concat("http://example.org/person/", iriSafe(a0)), "http://example.org/")](
          Extend[graph ← rml:defaultGraph](
            Source[people.csv](a0 ← id, a1 ← name)))))))
```

Besides [RML-Core](https://w3id.org/rml/core/spec), the translation only reads the source, reference formulation and iterator of a logical source.
A mapping that uses any other property of the RML vocabulary is rejected, as ignoring it would give other quads.
Each graph of a mapping with named graphs is read as a mapping of its own.

The translation differs from the paper in these points, to follow RML-Core:

* **Normalization.** The update queries of Appendix A are not run on the mapping graph.
  The same steps are applied to the model that reading gives: reading takes steps 1 to 4, and the translation steps 5 and 6.
  Step 4 keeps the term type of the parent subject map, unlike Query 4.
  A referencing object map without join conditions is rejected if its parent triples map has another logical source.
* **Constant relations.** A constant relation operator, Relation(A, I), gives the tuples I of terms over the attributes A.
  A mapping without quads is the empty relation over the quad attributes, so that a union always has operands.
  A triples map without logical source has no references or templates, and is evaluated once:
  its source operator is the constant relation with one tuple.
* **An attribute per map.** Algorithm 2 gives a source operator one attribute per reference.
  Here, each term map, datatype map, language map, child map and parent map has attributes of its own for its references.
  RML-Core evaluates each map on its own and combines all of their values.
  So on the record `{ "names": ["Ann", "Anna"] }`, the subject template `http://example.org/{$.names[*]}` and the object reference `$.names[*]`
  give four triples: each subject with each name, and not only with its own.
  The references of one template still share their attribute: `{$.names[*]}/{$.names[*]}` only gives `Ann/Ann` and `Anna/Anna`.
* **Fewer references per source.** A source operator only reads the references of the maps that are evaluated on its records.
  Algorithm 2 reads more, which drops records: a record without a value for a reference gives no tuple.
* **No ϵ in joins.** An equijoin matches no ϵ, not even another ϵ.
  The relations of a mapping have no ϵ in join attributes, so this changes none of their datasets.
* **Joins on strings.** Each side of a join is extended with the string value of its child or parent map, and the join compares those.
  So templates, constants and values of different datatypes join: the JSON number `1` joins the CSV cell `1`.
* **More functions.** The extension functions also cover:
  * encoded templates: `iriSafe` and `uriSafe`;
  * datatype and language maps, which a constant literal can have too: `toLiteral` and `toLangLiteral`;
  * `rml:URI`: `toURI`, which checks for a valid URI where `toIRI` checks for a valid IRI;
  * `rml:UnsafeIRI` and `rml:UnsafeURI`: `toUnsafeIRI`, which prepends the base IRI to a value without scheme, and checks nothing.

  They take literals of any datatype, as values have natural datatypes.
* **Data errors.** An invalid term is a data error that aborts the mapping, instead of ϵ.
  Invalid terms are an invalid IRI or URI, an ill-formed language tag, and an ill-typed literal of a datatype map, for the datatypes that RML-Core validates.
* **Natural datatypes.** A literal that is the value of a reference keeps its natural datatype, unlike on line 16 of Algorithm 3:
  the JSON number `30` gives `"30"^^xsd:integer`.
* **Blank nodes per record.** A blank node map without expression gives `toRecordBNode(m, p, g)`, a fresh blank node per term map *m* and record position *p*.
  A source operator can bind an attribute to the position of each record for it.
  The identity *m* includes the triples map and the graph of the mapping, so triples maps that share the term map get blank nodes of their own.
* **Blank nodes per graph.** RML-Core scopes a blank node to its graph, so `toBNode(v, g)` and `toRecordBNode(m, p, g)` also take the graph *g* of the quad:
  a value or record has another blank node in each graph.
  The graph is therefore extended first, and not last as on lines 23 to 27 of Algorithm 1.
  A blank node that is a graph itself is in no graph, and takes `rml:defaultGraph` as *g*.

Where RML-Core leaves a choice:

* An `rml:UnsafeIRI` or `rml:UnsafeURI` term is not checked.
  The [term generation rules](https://w3id.org/rml/core/spec#generated-rdf-term-of-a-term-map) of RML-Core ask for a valid IRI or URI,
  but one of its [test cases](https://github.com/kg-construct/rml-core/tree/main/test-cases/RMLTC0027b-JSON) expects `<http://example.com/Person/Emily Smith>`.
* The `rml:termType` of a constant has no effect, as in RML-Core, also if it is not a term type.

## The lowering into SPARQL

`lowerRmlDataset` lowers the algebra one operator at a time.
Each relation of the top union becomes two constructs: one for the default graph, and one for the other graphs.
The first construct of the mapping above is this, with `alg:` for `internal://rml-algebra/`:

```text
Construct({ ?subject ?predicate ?object },
  Filter(sameTerm(?graph, rml:defaultGraph),
    Project({ ?subject, ?predicate, ?object, ?graph },
      Extend(?object, ?a1,
        Extend(?predicate, ex:name,
          Extend(?subject, <alg:toIRI>(<alg:concat>("http://example.org/person/", <alg:iriSafe>(?a0)), "http://example.org/"),
            Extend(?graph, rml:defaultGraph,
              SOURCE[people.csv](?a0 ← id, ?a1 ← name))))))))
```

The second one has the negated filter, and the template `GRAPH ?graph { ?subject ?predicate ?object }`.

The result is SPARQL algebra as [`@traqula/algebra-transformations-1-2`](https://github.com/comunica/traqula/tree/main/packages/algebra-transformations-1-2) defines it.
An engine has to extend that in two ways to evaluate it:

* The `SOURCE` operation (`MappingSource`, of type `TypesMapping.MAPPING_SOURCE`) names a logical source, the references to evaluate on each of its records,
  and the variables to bind their values to.
  `MappingAlgebraFactory` is the factory of the SPARQL algebra with this operation.
* Each function *f* of the RML algebra is the function `<internal://rml-algebra/f>` (`getRmlAlgebraFunctionIri`).
  An engine implements these functions, or rewrites them into functions of its own.

[`algebra-equivalence.md`](./algebra-equivalence.md) defines both.

## Install

```bash
$ yarn add @traqula/algebra-rml-alpha
```
