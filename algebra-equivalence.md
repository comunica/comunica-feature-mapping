# Why the SPARQL plan of a mapping is faithful to the RML algebra

[`@comunica/actor-query-parse-rml`](./packages/actor-query-parse-rml) turns an RML mapping into a plan in two steps:

1. **RML → RML algebra.** It follows the normalization and Algorithms 1 to 3 of
   [An Algebraic Foundation for Knowledge Graph Construction](https://arxiv.org/abs/2503.10385) (Min Oo and Hartig).
   Its changes for RML-Core are listed in [its README](./packages/actor-query-parse-rml/README.md#the-rml-algebra).
2. **RML algebra → SPARQL algebra.** The SPARQL algebra of Comunica, extended with one operation, `SOURCE`.

This document argues that step 2 preserves meaning:
for the algebra expression ω of a mapping, the plan gives exactly the quads of the RDF dataset of ω (Definition 3).
Numbers refer to the arXiv version of the paper. The [last section](#numbering-in-the-thesis) maps them to the thesis chapter.

## 1. Relations as solutions

The paper works with **relations** (A, I): a schema A of attributes and a set I of tuples t : A → T ∪ {ϵ},
where T is the set of RDF terms and ϵ is the error value (Definitions 1 and 2).
SPARQL works with **multisets of solutions** μ, partial functions from variables to T.

Each attribute *a* is lowered into the variable `?a` of the same name, and ϵ into "unbound":

> μ<sub>t</sub> = { ?a ↦ t(a) | a ∈ dom(t), t(a) ≠ ϵ }

For a fixed schema, t ↦ μ<sub>t</sub> is injective.
Lowering is written L(·). The claim, for every operator ω with schema A, is:

> **Lemma.** The distinct solutions of ⟦L(ω)⟧ are exactly { μ<sub>t</sub> | t ∈ ω }.

Multiplicities do not matter.
The SPARQL operators used here (extend, project, filter, join, union, values and construct) give distinct results that depend only on the distinct solutions of their inputs.
The plan of a mapping ends in a `DISTINCT`.
The lemma is proven by induction on ω, one operator at a time (sections 2 and 3). Section 4 lifts it from relations to datasets.

## 2. The `SOURCE` operation

SPARQL has no operator that reads non-RDF data, so the plan adds one.
It is defined in [`@comunica/utils-mapping`](./packages/utils-mapping/lib/Algebra.ts) as follows.

> **Definition.** Let *s* = (type, D) be a data source with type (D<sup>ds</sup>, D<sup>c1</sup>, D<sup>c2</sup>, L, L′, eval, eval′, cast) (Definitions 4 and 5),
> *q* ∈ L an iterator, and q′<sub>1</sub>, …, q′<sub>n</sub> ∈ L′ references. Then
>
> ⟦SOURCE<sub>s,q</sub>(?a<sub>1</sub> ← q′<sub>1</sub>, …, ?a<sub>n</sub> ← q′<sub>n</sub>)⟧ = ⦃ {?a<sub>1</sub> ↦ cast(v<sub>1</sub>), …, ?a<sub>n</sub> ↦ cast(v<sub>n</sub>)} | d in eval(D, q), (v<sub>1</sub>, …, v<sub>n</sub>) ∈ eval′(D, d, q′<sub>1</sub>) × … × eval′(D, d, q′<sub>n</sub>) ⦄

**Relation to the source operator.** With ℙ = {a<sub>i</sub> ↦ q′<sub>i</sub>},
this is Source<sup>(s,q,ℙ)</sup> of Definition 6 under the encoding of section 1.
Definition 6 also creates one tuple per record *d* and per element of the product X<sub>d</sub> of the values of its references.
Neither one ever produces ϵ, so every variable is bound.
A record without a value for some reference has an empty product, so it gives neither a tuple nor a solution.
The source operator is the RML counterpart of a triple pattern: a leaf that matches data and binds variables.
`SOURCE` is the same kind of leaf, so the rest of the plan is ordinary SPARQL.

Each part of the definition has a counterpart in the plan and in Comunica:

| Paper | `SOURCE` operation | Comunica |
|---|---|---|
| data source *s* = (type, D) | the query source assigned to the operation | a [`QuerySourceLogicalSource`](./packages/actor-query-source-identify-logical-source), identified once per reference formulation and source, and assigned with `assignOperationSource` |
| eval, eval′, cast of the type | its reference formulation | the actors on [`@comunica/bus-resolve-mapping-source`](./packages/bus-resolve-mapping-source), such as CSV and JSONPath |
| query *q* ∈ L | `iterator` | records selected by the iterator |
| ℙ : A → L′ | `references`, as pairs of variable and reference | the Cartesian product of `getRecordBindings` |

`cast` gives each value its natural datatype: `xsd:string` for CSV, and `xsd:string`, `xsd:integer`, `xsd:double` or `xsd:boolean` for JSON.
A JSON `null` is not a value, since `cast` is a partial function (Definition 4).
Two `SOURCE` operations can share a query source but have different iterators. Each operation is evaluated on its own.

## 3. The other operators

**Extend expressions.** Let L(φ) be the expression lowered from φ. Evaluated on μ<sub>t</sub>, L(φ) gives eval(φ, t) (Definition 9), or an expression error exactly when that is ϵ.
By induction on φ:

* A term lowers to itself.
* An attribute *a* lowers to `?a`, which is unbound exactly when t(a) = ϵ or a ∉ dom(t). An unbound variable is an error in SPARQL, as ϵ is in Definition 9.
* A function (f, φ<sub>1</sub>, …, φ<sub>n</sub>) lowers to `<internal://rml-algebra/f>(L(φ1), …, L(φn))`, which by definition gives f's value or an error when f gives ϵ.
  SPARQL evaluates the arguments first, and an argument that errors makes the call error.
  This matches Definition 9 only if f is **strict**, that is, if f(…, ϵ, …) = ϵ.
  Every function of the paper (Appendix B) and of this implementation is strict:
  each gives ϵ unless its arguments are terms of the right kind.

| RML algebra | SPARQL algebra | Why the lemma holds |
|---|---|---|
| Extend<sup>a</sup><sub>φ</sub>(r) (Def. 10) | `Extend(L(r), ?a, L(φ))` | SPARQL adds ?a ↦ value, or leaves μ as it is on an error, which gives μ<sub>t ∪ {a ↦ eval(φ,t)}</sub> because ϵ is unbound. a ∉ A, so `?a` is not yet bound. |
| Project<sup>P</sup>(r) (Def. 11) | `Project(L(r), {?a \| a ∈ P})` | μ<sub>t</sub> restricted to P is μ<sub>t[P]</sub>. |
| Union(r<sub>1</sub>, …, r<sub>n</sub>) (Def. 13) | `Union(L(r1), …, L(rn))`, or L(r<sub>1</sub>) for n = 1, or an empty `VALUES` for n = 0 | A union of multisets has the union of their distinct solutions. |
| EqJoin<sup>J</sup>(r<sub>1</sub>, r<sub>2</sub>) (Def. 12) | `Join(Filter(L(r1), bound(?a1)…), Filter(R, bound(?a1)…))`, where R is L(r<sub>2</sub>) with, for each (a<sub>1</sub>, a<sub>2</sub>) ∈ J, `Extend(·, ?a1, ?a2)` for the first pair with a<sub>1</sub>, and `Filter(·, sameTerm(?a1, ?a2))` for the others | See below. |

**EqJoin.** Because A<sub>1</sub> ∩ A<sub>2</sub> = ∅, the two sides of the join share only the variables `?a1` of J.
Compatibility on those variables, together with the `sameTerm` filters, is exactly t<sub>1</sub>(a<sub>1</sub>) = t<sub>2</sub>(a<sub>2</sub>) for every (a<sub>1</sub>, a<sub>2</sub>) ∈ J.
The merged solution is μ<sub>t1 ∪ t2</sub>, because `?a1` already has that value on the left.
The `bound` filters are needed because SPARQL lets an unbound variable match anything.
They make ϵ match nothing, whereas Definition 12 lets ϵ = ϵ match.
This deviation is not observable for a translated mapping.
Each of its join attributes is the string value (`concat`) of a constant, or of a reference or template over references.
`SOURCE` always binds those references, so a join attribute is never ϵ.

## 4. From the relation to the RDF dataset

Definition 3 turns a relation with the attributes subject, predicate, object and graph into the dataset of its **valid** tuples.
In a valid tuple, (t(subject), t(predicate), t(object)) is an RDF triple and t(graph) is an IRI or blank node.
The triple goes into the default graph if t(graph) is `rr:defaultGraph`, and into the named graph t(graph) otherwise.
As a set of quads, that dataset is
{ (t(s), t(p), t(o), g(t)) | t ∈ I<sub>valid</sub> }, with g(t) the default graph or t(graph).
RML-Core spells `rr:defaultGraph` as `rml:defaultGraph`.

The plan of a mapping is `DISTINCT(UNION(construct₁, …, constructₖ))`, built in four steps:

1. **One construct per relation of the top union.** Algorithm 1 gives ω = Union(ω<sub>1</sub>, …, ω<sub>k</sub>), with one ω<sub>i</sub> per normalized triples map.
   Definition 3 treats each tuple on its own, so the quads of ω are the union of the quads of the ω<sub>i</sub>.
   Nested unions are flattened the same way.
2. **The template.** The construct of ω<sub>i</sub> has the template `?subject ?predicate ?object ?graph` and instantiates it for each solution of L(ω<sub>i</sub>).
   It skips a solution that leaves a variable of the template unbound, which is the case for a tuple with ϵ in that position.
3. **Validity filters.** SPARQL also skips a triple that is not valid, but Comunica's construct does not.
   So the construct filters on `isIRI(?subject) || isBlank(?subject)`, `isIRI(?predicate)` and `isIRI(?graph) || isBlank(?graph)`.
   Together with step 2, these filters keep exactly I<sub>valid</sub>.
   A filter is left out when the topmost extend expression of the attribute only gives valid terms, such as `toIRI`, which gives an IRI or ϵ. On every solution that binds the variable, such a filter would be true anyway.
4. **The default graph.** No SPARQL expression yields the default graph, so a variable graph gives two constructs.
   One has `FILTER(sameTerm(?graph, rml:defaultGraph))` and puts its triples in the default graph.
   The other has `FILTER(!sameTerm(?graph, rml:defaultGraph))` and puts them in the graph `?graph`.
   These are the triples of G<sub>dflt</sub> and of the graphs G<sub>n</sub>.
   The first construct is left out when the graph cannot be an IRI.
   The price is that such a relation is evaluated twice.

**Constants in the template.** Unfolding a mapping as views ([`@comunica/actor-query-source-identify-rml`](./packages/actor-query-source-identify-rml)) needs constant terms in the template.
So ω<sub>i</sub> is first rewritten into Extend<sup>a1</sup><sub>c1</sub>(… Extend<sup>am</sup><sub>cm</sub>(ω′<sub>i</sub>)).
Here each a<sub>j</sub> is a quad attribute and each c<sub>j</sub> is a constant IRI or literal.
Such an extend operator moves to the top over the operators above it. Since attrs(c) = ∅, each step is a proposition of the paper:

* over another extend operator, by Proposition 6, if that operator's expression does not read a;
* over a project operator, by Proposition 1, if the projection keeps a;
* out of either side of an equijoin, by Proposition 5, if a is not a join attribute.

A projection that ends up empty is dropped.
Project<sup>{a}</sup>(Extend<sup>a</sup><sub>c</sub>(r)) has a tuple exactly when r has one, which is all that a construct with a constant template needs.
On the rewritten relation, Definition 3 puts c<sub>j</sub> in the position of a<sub>j</sub> for every tuple, so c<sub>j</sub> can go into the template.
If c<sub>j</sub> is not valid in its position, such as a literal subject, then no tuple is valid and the construct is left out.
Blank-node constants stay where they are, because a blank node in a template is fresh for each solution. RML-Core has no such constants anyway.

With the lemma of sections 2 and 3 for ω′<sub>i</sub>, the distinct quads of the plan are exactly the dataset of ω.

## 5. The rewrites of the functions

`optimizeExpressions` replaces each `<internal://rml-algebra/f>` with functions that Comunica implements.
Each rewrite is an equality between functions that holds for all arguments, errors included,
except that `toUnsafeIRI` becomes `IRI(STR(·))`, which resolves against the base IRI of the query instead of `rml:baseIRI` ([#12](https://github.com/jitsedesmet/comunica-feature-rml/issues/12)).
Some examples:

* `concat` becomes `to-literal(xsd:string, …)`, and nested ones are flattened, because concatenation is associative.
* `toIRI` becomes `to-iri`, which takes over the encoding of a template's references when exactly those parts are encoded, all with one encoding.

The [README](./packages/actor-query-parse-rml/README.md#the-lowering-into-sparql) lists all rewrites.

**Blank nodes.** Algorithm 1 takes an injective function S2B from strings to blank nodes as input, and `toBNode` applies it.
Here, S2B<sub>σ</sub>(x) = `<internal://blank>`("|σ|:σ" ∘ x), where σ is the `blankNodeScope` context entry.
It is injective for two reasons:

* `<internal://blank>` encodes every character other than `[a-z0-9]` as `_hex_`, which can be decoded.
* The prefix "|σ|:σ" is fixed and can be read back from the label: first the length |σ|, then σ itself.

So two scopes never share a blank node, which keeps apart the blank nodes of two mappings in one query.

## 6. Errors that abort

In the paper, an invalid input gives ϵ, and the tuple silently drops out of I<sub>valid</sub>.
RML-Core instead requires a data error to stop the mapping.
Examples of data errors are a generated IRI that is invalid, a relative IRI without a base, an ill-formed language tag, and `rdf:langString` without a language.
The mapping functions throw a non-expression error for these, which Comunica's extend does not catch, so the run fails.

> **A run that succeeds gives exactly the dataset of section 4.**

An application that hits a data error is either evaluated, and then the run fails, or it is not evaluated.
If it is not evaluated, its tuple cannot reach the output: Comunica only skips solutions that cannot contribute, such as one side of a join whose other side is empty.
Its value then changes nothing.
A run may still fail where the paper would give a dataset. That is what RML-Core requires.

## 7. Where the implementation deviates

* **Translation** (step 1). These deviations are in [the README](./packages/actor-query-parse-rml/README.md#the-rml-algebra):
  * A source operator reads only the references it needs.
  * Literals from references keep their natural datatype.
  * There are extra extension functions for encoded templates, datatype and language maps, and `rml:UnsafeIRI`.
  * Joins compare string values.
  * Union is n-ary.
* **Algebra:**
  * The functions accept literals of any datatype.
  * Data errors abort the run (section 6).
  * EqJoin does not match ϵ (section 3), which is not observable.
* **Lowering** (step 2): none. The only cost is that a generated graph evaluates its relation twice (section 4).
* **Not covered yet:**
  * `toIRI` resolves against the base, where the paper prepends it, and `toUnsafeIRI` ignores `rml:baseIRI` (section 5).
  * `toBNode` takes no graph.
  * A blank node map without an expression (RMLTC0012e) is not supported.

The [RML-Core test cases](https://github.com/kg-construct/rml-core/tree/main/test-cases) check the composition of both steps: 74 of 76 pass, and RMLTC0002g and RMLTC0012e are skipped (`yarn run spec` in [`engines/materialize-rml`](./engines/materialize-rml)).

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
| Appendices A, B and C | Appendices A.1, A.2 and A.3 |
