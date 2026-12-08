# Why the SPARQL plan of a mapping is faithful to the RML algebra

An RML mapping becomes a plan in two steps:

1. **RML → RML algebra**, following the normalization and Algorithms 1 to 3 of
   [An Algebraic Foundation for Knowledge Graph Construction](https://arxiv.org/abs/2503.10385) (Min Oo and Hartig),
   with the changes for RML-Core that [the README](./README.md#the-rml-algebra) lists.
2. **RML algebra → SPARQL algebra**, extended with one operation, `SOURCE`.

This document argues that step 2 preserves meaning:
for the algebra expression ω of a mapping, the constructs of the plan together give exactly the quads of the RDF dataset of ω (Definition 3).
Numbers refer to the arXiv version of the paper. The [last section](#numbering-in-the-thesis) maps them to the thesis chapter.

## 1. Relations as solutions

The paper works with **relations** (A, I): a schema A of attributes and a set I of tuples t : A → T ∪ {ϵ},
where T is the set of RDF terms and ϵ is the error value (Definitions 1 and 2).
SPARQL works with **multisets of solutions** μ, partial functions from variables to T.
They differ in two ways:

* **ϵ is a value, unbound is not.** A tuple has ϵ for an attribute, and functions and joins take it as a value.
  An unbound variable has no value, and evaluating it is an error.
* **A relation has a schema, a multiset of solutions does not.** An attribute that is ϵ is still in A, while an unbound variable is just not in dom(μ).
  The lowering therefore checks the schemas on the RML algebra, and rejects an operator that is not defined on the schemas of its operands.

Each attribute *a* is lowered into the variable `?a`, and ϵ into "unbound":

> μ<sub>t</sub> = { ?a ↦ t(a) | a ∈ dom(t), t(a) ≠ ϵ }

Lowering is written L(·). The claim, for every operator ω with schema A, is:

> **Lemma.** The distinct solutions of ⟦L(ω)⟧ are exactly { μ<sub>t</sub> | t ∈ ω }, and the in-scope variables of L(ω) are { ?a | a ∈ A }.

Multiplicities do not matter: the SPARQL operators used here give distinct results that depend only on the distinct solutions of their inputs, and a dataset is a set of quads.
The lemma is proven by induction on ω (sections 2 and 3). Section 4 lifts it from relations to datasets.

## 2. The `SOURCE` operation

SPARQL has no operator that reads non-RDF data, so the plan adds one.

> **Definition.** Let *s* = (type, D) be a data source with type (D<sup>ds</sup>, D<sup>c1</sup>, D<sup>c2</sup>, L, L′, eval, eval′, cast) (Definitions 4 and 5),
> *q* ∈ L an iterator, and q′<sub>1</sub>, …, q′<sub>n</sub> ∈ L′ references. Then
>
> ⟦SOURCE<sub>s,q</sub>(?a<sub>1</sub> ← q′<sub>1</sub>, …, ?a<sub>n</sub> ← q′<sub>n</sub>)⟧ = ⦃ {?a<sub>1</sub> ↦ cast(v<sub>1</sub>), …, ?a<sub>n</sub> ↦ cast(v<sub>n</sub>)} | d in eval(D, q), (v<sub>1</sub>, …, v<sub>n</sub>) ∈ V<sub>1</sub> × … × V<sub>n</sub> ⦄,
> where V<sub>i</sub> = eval′(D, d, q′<sub>i</sub>) ∩ dom(cast).
>
> With a record variable ?r, each solution of the k-th record of eval(D, q) also binds ?r to k, as an `xsd:integer` from 0.

With ℙ = {a<sub>i</sub> ↦ q′<sub>i</sub>}, this is Source<sup>(s,q,ℙ)</sup> of Definition 6 under the encoding of section 1:
one tuple per record and per element of the product of the values of its references.
Neither produces ϵ, so every variable is bound.
A record without a value for some reference has an empty product, so it gives neither a tuple nor a solution.
ℙ need not be injective: two attributes with the same reference each range over its values, which the translation relies on.

The record variable extends Definition 6 with the position of each record, which a blank node map without expression needs (section 5).
It requires a reference formulation to give its records in the same order every time, as
[the order of records](../bus-resolve-mapping-source/README.md#the-order-of-records) describes.

## 3. The other operators

**Extend expressions.** Let L(φ) be the expression lowered from φ. Evaluated on μ<sub>t</sub>, L(φ) gives eval(φ, t) (Definition 9), or an expression error exactly when that is ϵ:

* A term lowers to itself.
* An attribute *a* lowers to `?a`, which is unbound exactly when t(a) = ϵ.
* A function (f, φ<sub>1</sub>, …, φ<sub>n</sub>) lowers to `<internal://rml-algebra/f>(L(φ1), …, L(φn))`.
  Definition 7 does not require f to give ϵ when an argument is ϵ, while an ordinary SPARQL function errors when an argument does.
  So `<internal://rml-algebra/f>` is a functional form, like `COALESCE`: it takes an argument that errors as ϵ, applies f, and errors where f gives ϵ.

In each row, the lemma holds for the operands.

| RML algebra | SPARQL algebra | Why the lemma holds |
|---|---|---|
| Extend<sup>a</sup><sub>φ</sub>(r) (Def. 10) | `Extend(L(r), ?a, L(φ))` | SPARQL adds ?a ↦ value, or leaves μ as it is on an error, as ϵ is unbound. |
| Project<sup>P</sup>(r) (Def. 11) | `Project(L(r), {?a \| a ∈ P})` | μ<sub>t</sub> restricted to P is μ<sub>t[P]</sub>. |
| Union(r<sub>1</sub>, …, r<sub>n</sub>) (Def. 13), n ≥ 1 | `Union(L(r1), …, L(rn))` | A union of multisets has the union of their distinct solutions. |
| Relation(A, I), with tuples of IRIs and literals | `Values`, with the variables { ?a \| a ∈ A } and the solutions { μ<sub>t</sub> \| t ∈ I } | Its solutions are the μ<sub>t</sub> by definition. |
| EqJoin<sup>J</sup>(r<sub>1</sub>, r<sub>2</sub>) (Def. 12) | `Join(Filter(L(r1), bound(?a1)…), Filter(R, bound(?a1)…))`, where R is L(r<sub>2</sub>) with `Extend(·, ?a1, ?a2)` for each (a<sub>1</sub>, a<sub>2</sub>) ∈ J | See below. |

**EqJoin.** SPARQL joins on the variables that both sides share, and lets an unbound variable match anything.
EqJoin instead compares the values of attribute pairs.
The lowering makes the two agree: the right side copies each right attribute into the variable of its left attribute, so the sides share exactly those variables, and both sides must bind them.
A second pair with the same a<sub>1</sub> compares with `sameTerm` instead, as `?a1` is then already bound on the right.

For example, take EqJoin<sup>{(a, b)}</sup>(r<sub>1</sub>, r<sub>2</sub>), with the tuples { x ↦ `:s1`, a ↦ `"1"` } and { x ↦ `:s2`, a ↦ `"2"` } in r<sub>1</sub>,
and { y ↦ `:o1`, b ↦ `"1"` } and { y ↦ `:o3`, b ↦ `"3"` } in r<sub>2</sub>. It is lowered into:

```
Join(
  Filter(L(r1), bound(?a)),
  Filter(Extend(L(r2), ?a, ?b), bound(?a)))
```

The right side gives { ?y ↦ `:o1`, ?b ↦ `"1"`, ?a ↦ `"1"` } and { ?y ↦ `:o3`, ?b ↦ `"3"`, ?a ↦ `"3"` }.
The sides only share ?a, so the join gives the one solution { ?x ↦ `:s1`, ?a ↦ `"1"`, ?y ↦ `:o1`, ?b ↦ `"1"` }, which is the one tuple of the equijoin.

One case differs from Definition 12: two ϵ values match in the paper, but not here, as the `bound` filters drop them.
A translated mapping never has ϵ in a join attribute, so this never shows.

> **For optimizations.** The lowered join only equals EqJoin because of the `bound` filters and of the extends that copy the right attributes.
> An optimization has to keep each filter below the join, on its own operand, unless it proves that the operand always binds the variable.
> It may not project away the join variables or those extends below the join, pull the extends above it, or rename the variables on one side only.
> Reordering joins is fine as long as every operand keeps its filters and extends.

## 4. From the relation to the RDF dataset

Definition 3 turns a relation with the attributes subject, predicate, object and graph into the dataset of its **valid** tuples.
In a valid tuple, (t(subject), t(predicate), t(object)) is an RDF triple and t(graph) is an IRI or blank node.
The triple goes into the default graph if t(graph) is `rml:defaultGraph`, and into the named graph t(graph) otherwise.

The plan of a mapping is a list of constructs, of which the quads are combined:

1. **One construct per relation of the top union.** Algorithm 1 gives ω = Union(ω<sub>1</sub>, …, ω<sub>k</sub>), with one ω<sub>i</sub> per normalized triples map.
   Definition 3 treats each tuple on its own, so the quads of ω are the union of the quads of the ω<sub>i</sub>.
   A constant relation without tuples, as for a mapping without quads, gives no construct.
2. **The template.** The construct of ω<sub>i</sub> instantiates the template `?subject ?predicate ?object ?graph` for each solution of L(ω<sub>i</sub>).
   It leaves out a quad with an unbound variable, which is a tuple with ϵ in that position.
   A quad that is not valid RDF, such as one with a literal subject, is a tuple that is not valid, and is to be pruned where the quads are used.
3. **The default graph.** No SPARQL expression yields the default graph, so each relation gives two constructs:
   one with `FILTER(sameTerm(?graph, rml:defaultGraph))`, which puts its triples in the default graph,
   and one with the negated filter, which puts them in the graph `?graph`.

## 5. The rewrites of the functions

The functional forms of section 3 are then rewritten into functions that an engine implements, which error when an argument does.
Such a rewrite is only correct for a function f that gives ϵ when an argument is ϵ.
Definition 7 does not ask that of a function, but every function that a translated mapping uses does: each gives ϵ unless its arguments are terms of the right kind, like those of Appendix B.
Any other function keeps its IRI, and an engine has to implement it as a functional form.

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

**Blank nodes.** Algorithm 1 takes an injective function S2B from strings to blank nodes as input, and `toBNode` applies it.
RML-Core scopes a blank node to its graph, so S2B is here an injective function of the scope σ of the mapping, of the value v, and of the graph g of the quad.
A blank node map without expression has no value, so `toRecordBNode` uses the position p of the record and the identity m of the term map instead.
A blank node that is a graph itself is in no graph, and takes `rml:defaultGraph` as g.
`<internal://blank>` is injective on its arguments, and the number of arguments tells the blank nodes of values apart from those of records.
So two scopes never share a blank node, which keeps apart the blank nodes of two mappings in one query, and neither do two graphs.

## 6. Errors that stop the mapping

The paper and RML-Core disagree on what an invalid value does.
In the paper, a function such as `toIRI` gives ϵ: that tuple gives no quad, and the mapping goes on.
RML-Core calls this a **data error**, and its test cases expect the whole mapping to fail, such as RMLTC0019b (an invalid IRI) and RMLTC0015b (an invalid language tag).

This implementation follows RML-Core:
an IRI or URI that is invalid, also after its base IRI, an ill-formed language tag, `rdf:langString` as datatype,
or an ill-typed literal of a datatype map, for the datatypes that RML-Core validates, stops the run.
So a run that succeeds gives exactly the dataset of section 4, and a run with a data error fails, where the paper would only leave out the quads of that tuple.

## 7. Where the implementation deviates

* **Normalization.** The paper normalizes the mapping graph with SPARQL update queries (Appendix A). This implementation applies the same steps to its model of the mapping:
  reading takes steps 1 to 4, and the rule `normalizeTriplesMap` steps 5 and 6, which the thesis splits into its steps 6 and 7.
  The result is the set of normalized triples maps that Algorithm 1 iterates over.
* **Translation.** [The README](./README.md#the-rml-algebra) lists the changes for RML-Core, and the choices it leaves.
* **Algebra:**
  * A source operator can bind the position of each record (section 2).
  * `toBNode` and `toRecordBNode` take the graph of the quad, which is extended first (section 5).
  * A constant relation is an operator (section 3), and a union has at least one operand.
  * The functions accept literals of any datatype, and `toURI` is added for `rml:URI`.
  * Data errors abort the run (section 6).
  * EqJoin does not match ϵ (section 3), which is not observable.
* **Lowering:** none.

All [RML-Core test cases](https://github.com/kg-construct/rml-core/tree/main/test-cases) pass on the composition of both steps.

## Numbering in the thesis

| [arXiv 2503.10385](https://arxiv.org/abs/2503.10385) | Thesis chapter 5 |
|---|---|
| Definitions 1–3 | Definitions 5.3.1–5.3.3 |
| Definitions 4–13 | Definitions 5.4.1–5.4.10 |
| Definitions 14–16 | Definitions 5.5.1–5.5.3 |
| Algorithms 1–3 | Algorithms 2–4 |
| Propositions 1 and 2 | Propositions 5.7.1 and 5.7.2 |
| Corollary 1 | Corollary 5.7.3 |
| Propositions 3–6 | Propositions 5.7.4–5.7.7 |
| Normalization steps 1–5 and 6 | Normalization steps 1–5, and 6 and 7 |
| Appendices A, B and C | Appendices A.1, A.2 and A.3 |
