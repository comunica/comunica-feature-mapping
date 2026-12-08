# Why the SPARQL plan of a mapping is faithful to the RML algebra

An RML mapping becomes a plan in two steps:

1. **RML → RML algebra**, following the normalization and Algorithms 1 to 3 of
   [An Algebraic Foundation for Knowledge Graph Construction](https://arxiv.org/abs/2503.10385) (Min Oo and Hartig),
   with the changes for RML-Core that [the README](./README.md#the-rml-algebra) lists.
2. **RML algebra → SPARQL algebra**, extended with one operation, `SOURCE`.

This document argues that step 2 preserves meaning:
the constructs of the plan together give exactly the quads of the RDF dataset of the algebra expression of the mapping (Definition 3).
Definitions and algorithms are numbered as in the paper.
All [RML-Core test cases](https://github.com/kg-construct/rml-core/tree/main/test-cases) pass on the composition of both steps.

## 1. Relations as solutions

The paper works with **relations**: sets of tuples, which give each attribute an RDF term or the error value ϵ (Definitions 1 and 2).
SPARQL works with **solutions**, which bind variables to RDF terms.

The lowering turns each attribute *a* into the variable `?a`, and ϵ into "unbound".
A tuple thus becomes the solution that binds `?a` to the value of each attribute *a* that is not ϵ.

The claim is that, for every operator ω, its lowering L(ω) gives exactly the solutions of the tuples of ω.
Sections 2 and 3 go over the operators, and section 4 goes from relations to datasets.

ϵ and "unbound" do not behave the same, which is what the lowering has to take care of:
ϵ is a value that functions and joins take like any other, while an unbound variable has no value, and evaluating it is an error.
A solution can also occur more than once, which does not matter, as a dataset is a set of quads.

## 2. The `SOURCE` operation

SPARQL has no operator that reads non-RDF data, so the plan adds one: the source operator of the paper (Definition 6), with a variable per attribute.

> **Definition.** SOURCE<sub>s,q</sub>(?a<sub>1</sub> ← q′<sub>1</sub>, …, ?a<sub>n</sub> ← q′<sub>n</sub>) reads the data source *s*.
> The iterator *q* selects the records in its data, and each reference q′<sub>i</sub> gives the values of a record, as RDF terms.
> For each record, the operation gives one solution per combination of a value for each variable ?a<sub>i</sub>, taken from the values of its reference q′<sub>i</sub>.
>
> With a record variable ?r, each solution also binds ?r to the position of its record, as an `xsd:integer` from 0.

This is Source<sup>(s,q,ℙ)</sup> of Definition 6, where ℙ gives each attribute a<sub>i</sub> its reference q′<sub>i</sub>:
one tuple per record and per combination of the values of its references.
Neither produces ϵ, so every variable is bound.
A record without a value for some reference has no combination, so it gives neither a tuple nor a solution.
Two variables with the same reference each range over its values, which the translation relies on.

The record variable is an addition to Definition 6, for a blank node map without expression, which needs the position of each record (section 5).
It requires a reference formulation to give its records in the same order every time, as
[the order of records](../bus-resolve-mapping-source/README.md#the-order-of-records) describes.

## 3. The other operators

**Expressions.** A term is lowered into itself, an attribute *a* into `?a`,
and a function f(φ<sub>1</sub>, …, φ<sub>n</sub>) into `<internal://rml-algebra/f>(L(φ1), …, L(φn))`.
The paper does not require a function to be strict, that is, to give ϵ when an argument is ϵ (Definition 7),
while an ordinary SPARQL function errors when an argument does.
So `<internal://rml-algebra/f>` is a functional form, like `COALESCE`: it takes an argument that errors as ϵ, applies f, and errors where f gives ϵ.
A lowered expression thus gives the value of its expression (Definition 9), or errors exactly when that value is ϵ.

| RML algebra | SPARQL algebra | Why it is the same |
|---|---|---|
| Extend<sup>a</sup><sub>φ</sub>(r) (Def. 10) | `Extend(L(r), ?a, L(φ))` | SPARQL binds ?a to the value, or leaves it unbound on an error, which is ϵ. |
| Project<sup>P</sup>(r) (Def. 11) | `Project(L(r), {?a \| a ∈ P})` | Both keep only the attributes of P. |
| Union(r<sub>1</sub>, …, r<sub>n</sub>) (Def. 13) | `Union(L(r1), …, L(rn))` | Both give the tuples of every operand. |
| Relation(A, I), a constant relation | `Values`, with a variable per attribute of A and a solution per tuple of I | Its solutions are those of the tuples by definition. |
| EqJoin<sup>J</sup>(r<sub>1</sub>, r<sub>2</sub>) (Def. 12) | `Join(Filter(L(r1), bound(?a1)…), Filter(R, bound(?a1)…))`, where R is L(r<sub>2</sub>) with `Extend(·, ?a1, ?a2)` for each (a<sub>1</sub>, a<sub>2</sub>) ∈ J | See below. |

**EqJoin.** SPARQL joins on the variables that both sides share, and lets an unbound variable match anything.
EqJoin instead compares the values of attribute pairs, and ϵ matches nothing there,
not even another ϵ, which is one of the changes of [the README](./README.md#the-rml-algebra).
The lowering makes the two agree: the right side copies each right attribute into the variable of its left attribute, so the sides share exactly those variables,
and the `bound` filters make both sides bind them.

For example, take EqJoin<sup>{(a, b)}</sup>(r<sub>1</sub>, r<sub>2</sub>), with the tuples { x ↦ `:s1`, a ↦ `"1"` } and { x ↦ `:s2`, a ↦ `"2"` } in r<sub>1</sub>,
and { y ↦ `:o1`, b ↦ `"1"` } and { y ↦ `:o3`, b ↦ `"3"` } in r<sub>2</sub>. It is lowered into:

```
Join(
  Filter(L(r1), bound(?a)),
  Filter(Extend(L(r2), ?a, ?b), bound(?a)))
```

The right side gives { ?y ↦ `:o1`, ?b ↦ `"1"`, ?a ↦ `"1"` } and { ?y ↦ `:o3`, ?b ↦ `"3"`, ?a ↦ `"3"` }.
The sides only share ?a, so the join gives the one solution { ?x ↦ `:s1`, ?a ↦ `"1"`, ?y ↦ `:o1`, ?b ↦ `"1"` }, which is the one tuple of the equijoin.

> **For optimizations.** The lowered join only equals EqJoin because of the `bound` filters and of the extends that copy the right attributes.
> An optimization has to keep both below the join, each on its own side.
> It can only drop a filter if it proves that its side always binds the variable.

## 4. From the relation to the RDF dataset

Definition 3 turns a relation with the attributes subject, predicate, object and graph into an RDF dataset.
Each tuple of which the subject, predicate and object are an RDF triple, and the graph is an IRI or blank node, gives a quad.
Its triple goes into the default graph if its graph is `rml:defaultGraph`, and into that named graph otherwise.

The plan of a mapping is a list of constructs, of which the quads are combined:

1. **One construct per relation of the top union.** The algebra of a mapping is a union of one relation per normalized triples map (Algorithm 1).
   Definition 3 treats each tuple on its own, so the quads of the union are the quads of its relations together.
2. **The template.** The construct of a relation instantiates the template `?subject ?predicate ?object ?graph` for each of its solutions.
   It leaves out a quad with an unbound variable, which is a tuple with ϵ in that position.
   A quad that is not valid RDF, such as one with a literal subject, is to be pruned where the quads are used.
3. **The default graph.** No SPARQL expression yields the default graph, so each relation gives two constructs:
   one with `FILTER(sameTerm(?graph, rml:defaultGraph))`, which puts its triples in the default graph,
   and one with the negated filter, which puts them in the graph `?graph`.

## 5. The rewrites of the functions

The functional forms of section 3 are then rewritten into functions that an engine implements, which error when an argument does.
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

## 6. Errors that stop the mapping

The paper and RML-Core disagree on what an invalid value does.
In the paper, a function such as `toIRI` gives ϵ: that tuple gives no quad, and the mapping goes on.
RML-Core calls this a **data error**, and its test cases expect the whole mapping to fail.

This implementation follows RML-Core: a data error, such as an invalid IRI or an ill-formed language tag, stops the run.
So a run that succeeds gives exactly the dataset of section 4, and a run with a data error fails, where the paper would only leave out the quads of that tuple.
