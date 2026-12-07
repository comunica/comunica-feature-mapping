# Why the SPARQL plan of a mapping is faithful to the RML algebra

[`@comunica/actor-query-parse-rml`](./packages/actor-query-parse-rml) turns an RML mapping into a plan in two steps:

1. **RML → RML algebra.** It follows the normalization and Algorithms 1 to 3 of
   [An Algebraic Foundation for Knowledge Graph Construction](https://arxiv.org/abs/2503.10385) (Min Oo and Hartig).
   It normalizes while reading and translating instead of rewriting the mapping graph (section 7).
   Its changes for RML-Core are listed in [its README](./packages/actor-query-parse-rml/README.md#the-rml-algebra).
2. **RML algebra → SPARQL algebra.** The SPARQL algebra of Comunica, extended with one operation, `SOURCE`.

This document argues that step 2 preserves meaning:
for the algebra expression ω of a mapping, the plan gives exactly the quads of the RDF dataset of ω (Definition 3).
Numbers refer to the arXiv version of the paper. The [last section](#numbering-in-the-thesis) maps them to the thesis chapter.

## 1. Relations as solutions

The paper works with **relations** (A, I): a schema A of attributes and a set I of tuples t : A → T ∪ {ϵ},
where T is the set of RDF terms and ϵ is the error value (Definitions 1 and 2).
SPARQL works with **multisets of solutions** μ, partial functions from variables to T.
Two differences between them need care.

* **ϵ is a value, unbound is not.** In the paper, ϵ is a value like a term:
  a tuple has it for an attribute, an extension function takes and returns it (Definition 7), and an equijoin compares it (Definition 12).
  In SPARQL, an unbound variable has no value. Evaluating it is an error, and an error is not a value either (§17.2 of SPARQL 1.1 and 1.2).
  Section 3 shows how functions and the equijoin deal with this.
* **A relation has a schema, a multiset of solutions does not.** An attribute that is ϵ is still in A, while an unbound variable is just not in dom(μ).
  The SPARQL algebra (§18) carries no variables besides its solutions.
  Its in-scope variables (§18.2.1) are a syntactic notion that only rules out queries, such as a `BIND` to a variable that is already in scope.
  Comunica does track them: the metadata of each operation lists its variables, and its extend rejects a variable in that list.
  The lowering keeps the schema on the side of the RML algebra.
  It rejects an operator that is not defined on the schemas of its operands (`getRmlSchema`),
  such as an extend of an attribute that its input has, so it never has to interpret a case that the paper leaves undefined.

Each attribute *a* is lowered into the variable `?a` of the same name, and ϵ into "unbound":

> μ<sub>t</sub> = { ?a ↦ t(a) | a ∈ dom(t), t(a) ≠ ϵ }

For a fixed schema, t ↦ μ<sub>t</sub> is injective.
Lowering is written L(·). The claim, for every operator ω with schema A, is:

> **Lemma.** The distinct solutions of ⟦L(ω)⟧ are exactly { μ<sub>t</sub> | t ∈ ω }, and the in-scope variables of L(ω) are { ?a | a ∈ A }.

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
Neither one ever produces ϵ, so every variable is bound, and the in-scope variables are ?a<sub>1</sub>, …, ?a<sub>n</sub>.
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
* A function (f, φ<sub>1</sub>, …, φ<sub>n</sub>) lowers to `<internal://rml-algebra/f>(L(φ1), …, L(φn))`.
  An ordinary SPARQL function is **strict**: an argument that is unbound or errors makes the call error (§17.2).
  That would only match Definition 9 if f(…, ϵ, …) = ϵ, which Definition 7 does not require.
  So `<internal://rml-algebra/f>` is defined as a **functional form**, like `COALESCE` and `IF`, which handle the errors of their arguments themselves (§17.4.1).
  It evaluates each argument, takes an expression error as ϵ, applies f, and gives an expression error where f gives ϵ.
  It then gives eval(φ, t), or an error exactly when that is ϵ, whatever f does with ϵ.
  The SPARQL algebra itself does not require strictness: §18 only uses expr(μ), a term or an error.
  §17.6 also lets an implementation give a value where the specification gives an error.
  Comunica supports such functions: an expression function gets its arguments unevaluated, as the mapping functions of this repository do.
  Section 5 replaces these functional forms with strict functions, which is only correct for a strict f.

| RML algebra | SPARQL algebra | Why the lemma holds |
|---|---|---|
| Extend<sup>a</sup><sub>φ</sub>(r) (Def. 10) | `Extend(L(r), ?a, L(φ))` | SPARQL adds ?a ↦ value, or leaves μ as it is on an error, which gives μ<sub>t ∪ {a ↦ eval(φ,t)}</sub> because ϵ is unbound. a ∉ A, so `?a` is not in scope, and not bound. |
| Project<sup>P</sup>(r) (Def. 11) | `Project(L(r), {?a \| a ∈ P})` | μ<sub>t</sub> restricted to P is μ<sub>t[P]</sub>. |
| Union(r<sub>1</sub>, …, r<sub>n</sub>) (Def. 13) | `Union(L(r1), …, L(rn))`, or L(r<sub>1</sub>) for n = 1, or an empty `VALUES` for n = 0 | A union of multisets has the union of their distinct solutions. |
| EqJoin<sup>J</sup>(r<sub>1</sub>, r<sub>2</sub>) (Def. 12) | `Join(Filter(L(r1), bound(?a1)…), Filter(R, bound(?a1)…))`, where R is L(r<sub>2</sub>) with, for each (a<sub>1</sub>, a<sub>2</sub>) ∈ J, `Extend(·, ?a1, ?a2)` for the first pair with a<sub>1</sub>, and `Filter(·, sameTerm(?a1, ?a2))` for the others | See below. |

**EqJoin.** Because A<sub>1</sub> ∩ A<sub>2</sub> = ∅, the two sides of the join share only the variables `?a1` of J.
Compatibility on those variables, together with the `sameTerm` filters, is exactly t<sub>1</sub>(a<sub>1</sub>) = t<sub>2</sub>(a<sub>2</sub>) for every (a<sub>1</sub>, a<sub>2</sub>) ∈ J.
The merged solution is μ<sub>t1 ∪ t2</sub>, because `?a1` already has that value on the left.
A second pair with the same a<sub>1</sub> uses a `sameTerm` filter, because `?a1` is then in scope on the right, where an extend would not be defined.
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

The plan of a mapping is `DISTINCT(UNION(construct₁, …, constructₖ))`, built in three steps:

1. **One construct per relation of the top union.** Algorithm 1 gives ω = Union(ω<sub>1</sub>, …, ω<sub>k</sub>), with one ω<sub>i</sub> per normalized triples map.
   Definition 3 treats each tuple on its own, so the quads of ω are the union of the quads of the ω<sub>i</sub>.
   Nested unions are flattened the same way.
2. **The template.** The construct of ω<sub>i</sub> has the template `?subject ?predicate ?object ?graph` and instantiates it for each solution of L(ω<sub>i</sub>).
   SPARQL leaves out a triple with an unbound variable, and one that is not valid RDF, such as one with a literal subject (§16.2).
   For a quad, the graph must likewise be an IRI or a blank node, as in an RDF dataset.
   An unbound variable is a tuple with ϵ in that position, and an invalid quad a tuple with a term that its position does not admit,
   so the construct keeps exactly the quads of I<sub>valid</sub>.
3. **The default graph.** No SPARQL expression yields the default graph, so a variable graph gives two constructs.
   One has `FILTER(sameTerm(?graph, rml:defaultGraph))` and puts its triples in the default graph.
   The other has `FILTER(!sameTerm(?graph, rml:defaultGraph))` and puts them in the graph `?graph`.
   These are the triples of G<sub>dflt</sub> and of the graphs G<sub>n</sub>.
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
If c<sub>j</sub> is not valid in its position, such as a literal subject, then no tuple is valid, and the construct leaves out every triple, as SPARQL requires.
Blank-node constants stay where they are, because a blank node in a template is fresh for each solution. RML-Core has no such constants anyway.

With the lemma of sections 2 and 3 for ω′<sub>i</sub>, the distinct quads of the plan are exactly the dataset of ω.

## 5. The rewrites of the functions

`optimizeExpressions` replaces each `<internal://rml-algebra/f>` with functions that Comunica implements.
Those functions are strict, so a rewrite is only correct for a strict f, one with f(…, ϵ, …) = ϵ.
Every function that it rewrites is strict: each gives ϵ unless its arguments are terms of the right kind, like those of Appendix B.
Any other function keeps its IRI, and an engine has to implement it as the functional form of section 3.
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

## 6. Errors that stop the mapping

The paper and RML-Core disagree on what an invalid value does.
Take a subject template `http://ex.org/{name}` and a record whose name contains a space, so the generated IRI is invalid.

* In the paper, `toIRI` gives ϵ there. That tuple gives no quad, and the mapping goes on to generate all other quads.
* RML-Core calls this a **data error**, and expects the whole mapping to fail.
  Its test cases mark such mappings as "Error expected", such as RMLTC0019b (an invalid IRI) and RMLTC0015b (an invalid language tag).

This implementation follows RML-Core.
The data errors are an invalid IRI, a relative IRI without a base IRI, an ill-formed language tag, and `rdf:langString` as datatype.
For these, the mapping functions throw an error that is not a SPARQL expression error.
Comunica's extend only turns an expression error into an unbound variable, so this error stops the run.
The functional form of section 3 does not catch it either.

What remains of the claim is this:

> **A run that succeeds gives exactly the dataset of section 4.**

If no function application hits a data error, the functions give the same values as in the paper, so the plan gives the dataset of section 4.
If one does, the run fails, where the paper would only leave out the quads of that tuple. That is the difference that RML-Core asks for.

There is one subtlety. Comunica does not have to evaluate every application.
If one side of a join is empty, for example, it may never read the other side.
A data error in a tuple that is never read then goes unnoticed, and the run succeeds.
That does not change the output, as such a tuple cannot give a quad anyway.
Whether a run with a data error fails can therefore depend on how Comunica evaluates the plan, but the output of a run that succeeds cannot.

## 7. Where the implementation deviates

* **Normalization** (step 1). The paper normalizes the mapping graph with SPARQL update queries (Appendix A), and Algorithm 1 reads the normalized graph.
  This implementation does not rewrite the mapping graph. It applies the same steps to its typed model of the mapping:
  * reading takes steps 1 to 4: classes become `rdf:type` quad maps, constant shortcuts become constant term maps, each predicate map is combined with each object map, and a referencing object map without join conditions takes the parent's subject map;
  * the rule `normalizeTriplesMap` takes steps 5 and 6: one normalized triples map per predicate-object combination and graph map.

  The result is the set of normalized triples maps that Algorithm 1 iterates over.
  A copied triples map shares its logical source and subject map with the original, and a referencing object map holds the logical source and subject map of its parent.
  Those are all that Algorithm 1 reads of a parent, so it gives the same relations as on the normalized graph.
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
* **Comunica.** The argument relies on the semantics of SPARQL, not on how Comunica implements it.
  Where Comunica deviates, a skipped engine test and a Comunica issue record that, and nothing works around it:
  * Comunica's `CONSTRUCT` keeps triples that are not valid RDF ([comunica/comunica#2108](https://github.com/comunica/comunica/issues/2108)), so a relation whose tuples give invalid quads also gives those quads.
    No translated mapping has such tuples, as RML-Core only admits valid term types in each position, which reading checks.
* **Lowering** (step 2): none. Its costs, such as a generated graph evaluating its relation twice (section 4), are tracked in [#26](https://github.com/jitsedesmet/comunica-feature-rml/issues/26).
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
