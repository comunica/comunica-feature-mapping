# Why the SPARQL plan of a mapping is faithful to the RML algebra

An RML mapping becomes a plan in two steps:

1. **RML → RML algebra**, following the normalization and Algorithms 1 to 3 of
   [An Algebraic Foundation for Knowledge Graph Construction](https://arxiv.org/abs/2503.10385) (Min Oo and Hartig),
   with the changes for RML-Core that [the README](./README.md#the-rml-algebra) lists.
2. **RML algebra → SPARQL algebra**, extended with one operation, `SOURCE`.

This document argues that step 2 preserves meaning:
the constructs of the plan together give exactly the quads of the RDF dataset of the algebra expression of the mapping (Definition 3).
Definitions and algorithms are numbered as in the paper.
[The README](./README.md#the-lowering-into-sparql) shows a mapping with its algebra expression and its plan.

All [RML-Core test cases](https://github.com/kg-construct/rml-core/tree/main/test-cases) pass on both steps together, as [Comunica RML](../../README.md) evaluates them.

## 1. Relations as solutions

The paper works with **relations**: sets of tuples, which give each attribute an RDF term or the error value ϵ (Definitions 1 and 2).
SPARQL works with **solutions**, which bind variables to RDF terms.

The lowering turns each attribute *a* into the variable `?a`, and ϵ into "unbound".
A tuple thus becomes the solution that binds `?a` to the value of each attribute *a* that is not ϵ:
the tuple { x ↦ `:s`, y ↦ ϵ } becomes the solution { ?x ↦ `:s` }.

The claim is that, for every operator ω, its lowering L(ω) gives exactly the solutions of the tuples of ω.
Sections 2 and 3 go over the operators, and section 4 goes from relations to datasets.

ϵ and "unbound" do not behave the same, and the lowering has to take care of that.
ϵ is a value that functions and joins take like any other.
An unbound variable has no value, and evaluating it is an error.

A solution can also occur more than once.
That does not matter, as a dataset is a set of quads.

## 2. The `SOURCE` operation

SPARQL has no operator that reads non-RDF data, so the plan adds one: the source operator of the paper (Definition 6), with a variable per attribute.

> **Definition.** SOURCE<sub>s,q</sub>(?a<sub>1</sub> ← q′<sub>1</sub>, …, ?a<sub>n</sub> ← q′<sub>n</sub>) reads the data source *s*.
> The iterator *q* selects the records in its data, and each reference q′<sub>i</sub> gives the values of a record, as RDF terms.
> For each record, the operation gives one solution per combination of a value for each variable ?a<sub>i</sub> whose reference q′<sub>i</sub> has values in the record,
> and leaves the other variables unbound. So it gives at least one solution per record.
>
> With a record variable ?r, each solution also binds ?r to the position of its record, as an `xsd:integer` from 0.

For example, take SOURCE(?a ← `$.id`, ?b ← `$.names[*]`, ?c ← `$.names[*]`) with the record variable ?r,
on the records `{ "id": 7, "names": ["Ann", "Anna"] }` and `{ "id": 8, "names": [] }`.
The first record gives four solutions: each binds ?a to `7` and ?r to `0`, and ?b and ?c each to one of both names.
The second record gives one solution, which binds ?a to `8` and ?r to `1`, and leaves ?b and ?c unbound.

Source<sup>(s,q,ℙ)</sup> of Definition 6, where ℙ gives each attribute a<sub>i</sub> its reference q′<sub>i</sub>,
is lowered into `Filter(SOURCE(?a1 ← q′1, …), bound(?a1) && …)`, with a `bound` per reference:

* Both give one tuple or solution per record and per combination of the values of its references.
* A record without a value for some reference has no combination, so it gives no tuple.
  SOURCE gives a solution without that variable, which the `bound` filter drops.
* Neither produces ϵ: after the filter, every variable is bound.
* Two variables with the same reference each range over its values. The translation relies on that.

SOURCE keeps the records that the filter drops, so that a reference added to a SOURCE keeps the solutions of its other references.
One SOURCE can thus read the references of several constructs, which skip the template triples with unbound variables.

The record variable is an addition to Definition 6.
A blank node map without expression needs it, as the position of a record identifies its blank node (`toRecordBNode` in [the README](./README.md#the-rml-algebra)).
Whoever reads a logical source therefore has to give its records in the same order every time.

## 3. The other operators

**Expressions.** A term is lowered into itself, an attribute *a* into `?a`,
and a function f(φ<sub>1</sub>, …, φ<sub>n</sub>) into `<internal://rml-algebra/f>(L(φ1), …, L(φn))`.

The paper does not require a function to be strict, that is, to give ϵ when an argument is ϵ (Definition 7).
An ordinary SPARQL function is strict: it errors when an argument does.
So `<internal://rml-algebra/f>` is a functional form instead, like `COALESCE`: it takes an argument that errors as ϵ, applies f, and errors where f gives ϵ.
A lowered expression thus gives the value of its expression (Definition 9), or errors exactly when that value is ϵ.

| RML algebra | SPARQL algebra | Why it is the same |
|---|---|---|
| Extend<sup>a</sup><sub>φ</sub>(r) (Def. 10) | `Extend(L(r), ?a, L(φ))` | SPARQL binds ?a to the value, or leaves it unbound on an error, which is ϵ. |
| Project<sup>P</sup>(r) (Def. 11) | `Project(L(r), {?a \| a ∈ P})` | Both keep only the attributes of P. |
| Union(r<sub>1</sub>, …, r<sub>n</sub>) (Def. 13) | `Union(L(r1), …, L(rn))` | Both give the tuples of every operand. |
| Source<sup>(s,q,ℙ)</sup> (Def. 6) | `Filter(SOURCE(…), bound(?a1) && …)` | See section 2. |
| Relation(A, I), a constant relation | `Values`, with a variable per attribute of A and a solution per tuple of I | Its solutions are those of the tuples by definition. |
| EqJoin<sup>J</sup>(r<sub>1</sub>, r<sub>2</sub>) (Def. 12) | `Join(Filter(L(r1), bound(?a1)…), Filter(R, bound(?a1)…))`, where R is L(r<sub>2</sub>) with `Extend(·, ?a1, ?a2)` for each (a<sub>1</sub>, a<sub>2</sub>) ∈ J | See below. |

**EqJoin.** SPARQL joins on the variables that both sides share, and lets an unbound variable match anything.
EqJoin instead compares the values of attribute pairs, and ϵ matches nothing there,
not even another ϵ, which is one of the changes of [the README](./README.md#the-rml-algebra).
The lowering makes the two agree:

* The operands of an EqJoin have no attributes in common.
  The right side copies each right attribute into the variable of its left attribute, so the sides share exactly those variables.
* The `bound` filters make both sides bind them.

For example, EqJoin<sup>{(a, b)}</sup>(r<sub>1</sub>, r<sub>2</sub>) joins r<sub>1</sub> and r<sub>2</sub>, which share no attributes, on a = b.
Take the tuples { x ↦ `:s1`, a ↦ `"1"` } and { x ↦ `:s2`, a ↦ `"2"` } in r<sub>1</sub>,
and { y ↦ `:o1`, b ↦ `"1"` } and { y ↦ `:o3`, b ↦ `"3"` } in r<sub>2</sub>. The EqJoin is lowered into:

```
Join(
  Filter(L(r1), bound(?a)),
  Filter(Extend(L(r2), ?a, ?b), bound(?a)))
```

The right side gives { ?y ↦ `:o1`, ?b ↦ `"1"`, ?a ↦ `"1"` } and { ?y ↦ `:o3`, ?b ↦ `"3"`, ?a ↦ `"3"` }.
The sides only share ?a, so the join gives the one solution { ?x ↦ `:s1`, ?a ↦ `"1"`, ?y ↦ `:o1`, ?b ↦ `"1"` }, which is the one tuple of the equijoin.

SPARQL can not extend a variable that is already in scope.
So if a left attribute is in several pairs, as in EqJoin<sup>{(a, b), (a, c)}</sup>, which asks for a = b and a = c,
only the first pair becomes `Extend(·, ?a, ?b)`, and each later pair becomes `Filter(·, sameTerm(?a, ?c))` on the right side.
The translation of a mapping gives no such pairs.


## 4. From the relation to the RDF dataset

Definition 3 turns a relation with the attributes subject, predicate, object and graph into an RDF dataset.
A tuple gives a quad if its subject, predicate and object are an RDF triple, and its graph is an IRI or a blank node.
Its triple goes into the default graph if its graph is `rml:defaultGraph`, and into that named graph otherwise.

The plan of a mapping is a list of constructs, whose quads together are the dataset:

1. **One pair of constructs per relation of the top union.** The algebra of a mapping is a union of one relation per normalized triples map (Algorithm 1).
   Definition 3 treats each tuple on its own, so the quads of the union are the quads of its relations together.
2. **The template.** The constructs of a relation instantiate the template `?subject ?predicate ?object ?graph` for each of its solutions.
   They leave out a quad with an unbound variable, which is a tuple with ϵ in that position.
   A quad that is not valid RDF, such as one with a literal subject, is to be pruned where the quads are used.
3. **The default graph.** No SPARQL expression yields the default graph, so each relation gives two constructs:
   one with `FILTER(sameTerm(?graph, rml:defaultGraph))`, which puts its triples in the default graph,
   and one with the negated filter, which puts them in the graph `?graph`.

## 5. Errors that stop the mapping

The paper and RML-Core disagree on what an invalid value does.
In the paper, a function such as `toIRI` gives ϵ: that tuple gives no quad, and the mapping goes on.
RML-Core calls this a **data error**, and its test cases expect the whole mapping to fail.

The lowering leaves that choice to the functions `<internal://rml-algebra/f>`.
With functions that error, the plan gives the dataset of section 4 without the quads of that tuple, as in the paper.
An engine that follows RML-Core makes such a function stop the run instead.
A run that succeeds then gives exactly the dataset of section 4, and a run with a data error fails.
