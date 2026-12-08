# Why the SPARQL plan of a mapping is faithful to the RML algebra

[`@comunica/actor-query-parse-rml`](./README.md) turns an RML mapping into a plan in two steps:

1. **RML → RML algebra.** It follows the normalization and Algorithms 1 to 3 of
   [An Algebraic Foundation for Knowledge Graph Construction](https://arxiv.org/abs/2503.10385) (Min Oo and Hartig).
   It normalizes while reading and translating instead of rewriting the mapping graph (section 7).
   Its changes for RML-Core are listed in [its README](./README.md#the-rml-algebra).
2. **RML algebra → SPARQL algebra.** The SPARQL algebra of Comunica, extended with one operation, `SOURCE`.

This document argues that step 2 preserves meaning:
for the algebra expression ω of a mapping, the constructs of the plan together give exactly the quads of the RDF dataset of ω (Definition 3).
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
  such as an extend of an attribute that its input has.
  It only accepts more than the paper where section 7 lists it: a source operator without references, a constant relation, and a union of one or more relations.

Each attribute *a* is lowered into the variable `?a` of the same name, and ϵ into "unbound":

> μ<sub>t</sub> = { ?a ↦ t(a) | a ∈ dom(t), t(a) ≠ ϵ }

For a fixed schema, t ↦ μ<sub>t</sub> is injective.
Lowering is written L(·). The claim, for every operator ω with schema A, is:

> **Lemma.** The distinct solutions of ⟦L(ω)⟧ are exactly { μ<sub>t</sub> | t ∈ ω }, and the in-scope variables of L(ω) are { ?a | a ∈ A }.

Multiplicities do not matter.
The SPARQL operators used here (extend, project, filter, join, union, values and construct) give distinct results that depend only on the distinct solutions of their inputs,
and a dataset is a set of quads.
The lemma is proven by induction on ω, one operator at a time (sections 2 and 3). Section 4 lifts it from relations to datasets.

## 2. The `SOURCE` operation

SPARQL has no operator that reads non-RDF data, so the plan adds one.
It is defined in [`@comunica/utils-mapping`](../utils-mapping/lib/Algebra.ts) as follows.

> **Definition.** Let *s* = (type, D) be a data source with type (D<sup>ds</sup>, D<sup>c1</sup>, D<sup>c2</sup>, L, L′, eval, eval′, cast) (Definitions 4 and 5),
> *q* ∈ L an iterator, and q′<sub>1</sub>, …, q′<sub>n</sub> ∈ L′ references. Then
>
> ⟦SOURCE<sub>s,q</sub>(?a<sub>1</sub> ← q′<sub>1</sub>, …, ?a<sub>n</sub> ← q′<sub>n</sub>)⟧ = ⦃ {?a<sub>1</sub> ↦ cast(v<sub>1</sub>), …, ?a<sub>n</sub> ↦ cast(v<sub>n</sub>)} | d in eval(D, q), (v<sub>1</sub>, …, v<sub>n</sub>) ∈ V<sub>1</sub> × … × V<sub>n</sub> ⦄,
> where V<sub>i</sub> = eval′(D, d, q′<sub>i</sub>) ∩ dom(cast).
>
> With a record variable ?r, each solution of the k-th record d<sub>k</sub> of eval(D, q) also binds ?r to k, as an `xsd:integer` from 0.

**Relation to the source operator.** With ℙ = {a<sub>i</sub> ↦ q′<sub>i</sub>},
this is Source<sup>(s,q,ℙ)</sup> of Definition 6 under the encoding of section 1.
Definition 6 also creates one tuple per record *d* and per element of the product X<sub>d</sub> of the values of its references.
Neither one ever produces ϵ, so every variable is bound, and the in-scope variables are ?a<sub>1</sub>, …, ?a<sub>n</sub>, and ?r if it is there.
A record without a value for some reference has an empty product, so it gives neither a tuple nor a solution.
ℙ need not be injective: two attributes with the same reference each range over its values, as the product is over attributes.
The translation relies on that, with an attribute per reference of each map ([README](./README.md#the-rml-algebra)).
The source operator is the RML counterpart of a triple pattern: a leaf that matches data and binds variables.
`SOURCE` is the same kind of leaf, so the rest of the plan is ordinary SPARQL.

Each part of the definition has a counterpart in the plan and in Comunica:

| Paper | `SOURCE` operation | Comunica |
|---|---|---|
| data source *s* = (type, D) | `sourceUrl` and `referenceFormulation`, and the query source that a caller assigns to the operation for them | a [`QuerySourceLogicalSource`](../actor-query-source-identify-logical-source), which `identifyMappingSources` identifies once per reference formulation and source |
| eval, eval′, cast of the type | its reference formulation | the actors on [`@comunica/bus-resolve-mapping-source`](../bus-resolve-mapping-source), such as CSV and JSONPath |
| query *q* ∈ L | `iterator` | records selected by the iterator |
| ℙ : A → L′ | `references`, as pairs of variable and reference | the Cartesian product of `getRecordBindings` |

`cast` gives each value its natural datatype: `xsd:string` for CSV, and `xsd:string`, `xsd:integer`, `xsd:double` or `xsd:boolean` for JSON.
`cast` is a partial function (Definition 4), and a value outside its domain, such as a JSON `null` or an empty CSV cell, is dropped; a JSON object or array stops the run.
Two `SOURCE` operations can share a query source but have different iterators. Each operation is evaluated on its own.
The record variable extends Definition 6 with an attribute for the position of each record, which a blank node map without expression needs (section 5).
Definition 4 makes eval a function to a sequence, so the k-th record is well-defined.
[The order of records](../bus-resolve-mapping-source/README.md#the-order-of-records) describes how the actors of a reference formulation keep to that, and which blank nodes go wrong if one does not.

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
  Comunica supports such functions: an expression function gets its arguments unevaluated, as the mapping functions of this repository do.
  Section 5 replaces these functional forms with strict functions, which is only correct for a strict f.

In each row, the lemma holds for the operands, so each solution of L(r) is μ<sub>t</sub> for a tuple t of r.

| RML algebra | SPARQL algebra | Why the lemma holds |
|---|---|---|
| Extend<sup>a</sup><sub>φ</sub>(r) (Def. 10) | `Extend(L(r), ?a, L(φ))` | SPARQL adds ?a ↦ value, or leaves μ as it is on an error, which gives μ<sub>t ∪ {a ↦ eval(φ,t)}</sub> because ϵ is unbound. a ∉ A, so `?a` is not in scope, and not bound. |
| Project<sup>P</sup>(r) (Def. 11) | `Project(L(r), {?a \| a ∈ P})` | μ<sub>t</sub> restricted to P is μ<sub>t[P]</sub>. |
| Union(r<sub>1</sub>, …, r<sub>n</sub>) (Def. 13), n ≥ 1 | `Union(L(r1), …, L(rn))`, or L(r<sub>1</sub>) for n = 1 | A union of multisets has the union of their distinct solutions. |
| Relation(A, I), with tuples of IRIs and literals | `Values`, with the variables { ?a \| a ∈ A } and the solutions { μ<sub>t</sub> \| t ∈ I } | Its solutions are the μ<sub>t</sub> by definition. A tuple has a term for each attribute, so each variable is bound. A relation without attributes and with one tuple is the join identity. |
| EqJoin<sup>J</sup>(r<sub>1</sub>, r<sub>2</sub>) (Def. 12) | `Join(Filter(L(r1), bound(?a1)…), Filter(R, bound(?a1)…))`, where R is L(r<sub>2</sub>) with, for each (a<sub>1</sub>, a<sub>2</sub>) ∈ J, `Extend(·, ?a1, ?a2)` for the first pair with a<sub>1</sub>, and `Filter(·, sameTerm(?a1, ?a2))` for the others | See below. |

**EqJoin.** SPARQL joins on the variables that both sides share, and lets an unbound variable match anything.
EqJoin instead compares the values of attribute pairs.
The lowering makes the two agree:
the right side copies each right attribute into the variable of its left attribute, so the sides share exactly those variables,
and both sides must bind them.
A second pair with the same a<sub>1</sub> compares with `sameTerm` instead, as `?a1` is then already bound on the right.
The merged solution is μ<sub>t1 ∪ t2</sub>, as `?a1` has the same value on both sides.

One case differs from Definition 12: two ϵ values match in the paper, but not here, as the `bound` filters drop them.
A translated mapping never has ϵ in a join attribute, so this never shows:
each join attribute is a constant literal, or the `concat` of references, which `SOURCE` always binds, and `concat` of bound values is never ϵ.

> **Note for optimizer authors.** The lowered join only equals EqJoin because of the `bound` filters on both operands.
> Keep each of them below the join, on its own operand: pulling one above the join, merging the two, or dropping one is only correct with a proof that the operand always binds the variable.
> Metadata that a variable cannot be unbound is no such proof: Comunica's extend reports it for every variable until [comunica/comunica#2066](https://github.com/comunica/comunica/pull/2066) is released.
> The join variables and the extend that copies the right attribute look unused from above, but they are the join condition:
> do not project them away below the join, pull the extends above it, or rename them on one side only.
> Reordering and flattening joins is safe as long as every operand keeps its filters and extends.
> After view unfolding, the project around each unfolded pattern keeps the join variables of different patterns apart, so rename them apart before removing it.

## 4. From the relation to the RDF dataset

Definition 3 turns a relation with the attributes subject, predicate, object and graph into the dataset of its **valid** tuples.
In a valid tuple, (t(subject), t(predicate), t(object)) is an RDF triple and t(graph) is an IRI or blank node.
The triple goes into the default graph if t(graph) is `rr:defaultGraph`, and into the named graph t(graph) otherwise.
As a set of quads, that dataset is
{ (t(s), t(p), t(o), g(t)) | t ∈ I<sub>valid</sub> }, with g(t) the default graph or t(graph).
RML-Core spells `rr:defaultGraph` as `rml:defaultGraph`.

The plan of a mapping is a list of constructs, built in three steps.
A caller combines their quads, such as the parse actor with a distinct union, which Comunica evaluates although SPARQL has no union of quads.

1. **One construct per relation of the top union.** Algorithm 1 gives ω = Union(ω<sub>1</sub>, …, ω<sub>k</sub>), with one ω<sub>i</sub> per normalized triples map.
   Definition 3 treats each tuple on its own, so the quads of ω are the union of the quads of the ω<sub>i</sub>.
   Nested unions are flattened the same way, and a constant relation without tuples, as for a mapping without quads, gives no construct.
2. **The template.** The construct of ω<sub>i</sub> has the template `?subject ?predicate ?object ?graph` and instantiates it for each solution of L(ω<sub>i</sub>).
   It leaves out a quad with an unbound variable, which is a tuple with ϵ in that position.
   It may give a quad that is not valid RDF, such as one with a literal subject or graph, which is a tuple outside I<sub>valid</sub>.
   Those are to be pruned where the quads are used:
   by the engine for the result of the plan, as the result of a SPARQL `CONSTRUCT` has no invalid triples (§16.2), which Comunica does not do yet,
   and by the unfolding of views (`quadValidity` in [`@comunica/actor-query-source-identify-rml`](../actor-query-source-identify-rml)).
   What remains are exactly the quads of I<sub>valid</sub>.
   No translated mapping gives a literal or blank node where RML-Core forbids one, as reading only admits the term types it allows in each position.
   An IRI is only checked as section 7 says.
3. **The default graph.** No SPARQL expression yields the default graph, so each relation gives two constructs.
   One has `FILTER(sameTerm(?graph, rml:defaultGraph))` and puts its triples in the default graph.
   The other has `FILTER(!sameTerm(?graph, rml:defaultGraph))` and puts them in the graph `?graph`.
   These are the triples of G<sub>dflt</sub> and of the graphs G<sub>n</sub>.
   The price is that each relation is evaluated twice.

## 5. The rewrites of the functions

`optimizeExpressions` replaces each `<internal://rml-algebra/f>` with functions that Comunica implements.
Those functions are strict, so a rewrite is only correct for a strict f, one with f(…, ϵ, …) = ϵ.
Every function that it rewrites is strict: each gives ϵ unless its arguments are terms of the right kind, like those of Appendix B.
Any other function keeps its IRI, and an engine has to implement it as the functional form of section 3.
Each rewrite is an equality between functions for literal arguments, errors included, which are the only arguments of a translated mapping: values of `SOURCE`, fixed text, and results of other functions.
The lowering gives each function f of the RML algebra the IRI `<internal://rml-algebra/f>` (section 3), and `optimizeExpressions` then rewrites it:

| RML algebra | Lowered | Rewritten |
|---|---|---|
| concat(v₁, …, vₙ) | `<internal://rml-algebra/concat>(v₁, …, vₙ)` | `<internal://mapping/to-literal>(xsd:string, v₁, …, vₙ)`, with nested ones flattened, as concatenation is associative |
| iriSafe(v) | `<internal://rml-algebra/iriSafe>(v)` | `<internal://mapping/iri-safe>(v)` |
| uriSafe(v) | `<internal://rml-algebra/uriSafe>(v)` | `ENCODE_FOR_URI(STR(v))` |
| toLiteral(v, dt) | `<internal://rml-algebra/toLiteral>(v, dt)` | `<internal://mapping/to-literal>(dt, v)` |
| toLangLiteral(v, l) | `<internal://rml-algebra/toLangLiteral>(v, l)` | `<internal://mapping/to-langstr>(l, v)` |
| toIRI(v, b) | `<internal://rml-algebra/toIRI>(v, b)` | `<internal://mapping/to-iri>(b, "iri", v)`, which also encodes the references of a template with iriSafe when exactly those parts are encoded, all with iriSafe; otherwise `<internal://mapping/to-iri>(b, "unencoded-iri", v)` |
| toURI(v, b) | `<internal://rml-algebra/toURI>(v, b)` | `<internal://mapping/to-iri>(b, "uri", v)`, which also encodes the references of a template with uriSafe when exactly those parts are encoded, all with uriSafe; otherwise `<internal://mapping/to-iri>(b, "unencoded-uri", v)` |
| toUnsafeIRI(v, b) | `<internal://rml-algebra/toUnsafeIRI>(v, b)` | `<internal://mapping/to-iri>(b, "unsafe", v)`, which neither encodes nor checks |
| toBNode(v, g) | `<internal://rml-algebra/toBNode>(v, g)` | `<internal://blank>("σ", v, g)` |
| toRecordBNode(m, p, g) | `<internal://rml-algebra/toRecordBNode>(m, p, g)` | `<internal://blank>("σ", m, p, g)` |

A value v that is itself a concatenation is passed as its parts, except to `<internal://blank>`, which takes it as one argument.
`<internal://blank>` is the blank node function that view unfolding also uses.

**Blank nodes.** Algorithm 1 takes an injective function S2B from strings to blank nodes as input, and `toBNode` applies it.
RML-Core scopes a blank node to its graph, so S2B is here an injective function of the scope σ of the mapping, which is the `blankNodeScope` context entry,
of the value, and of the graph g of the quad: toBNode(v, g) = `<internal://blank>`(σ, v, g).
A blank node map without expression has no value, so `toRecordBNode`(m, p, g) = `<internal://blank>`(σ, m, p, g) uses the position p of the record and the identity m of the term map, its triples map and the graph of the mapping.
Both leave out g for a blank node that is a graph itself.
They are injective, and never give the same blank node:

* `<internal://blank>` writes each argument as the first letter of its term type, the length of its value and its value, so the arguments can be read back from their concatenation.
  Literals with the same lexical form are the same argument, as RML identifies a blank node by a string.
* It then keeps letters and digits and encodes every other character, `_` included, as `_hex_`, so the label can be decoded.
* The number of arguments tells the calls apart, except toBNode(v, g) and toRecordBNode(m, p), which both have three:
  there the last argument is an IRI or a blank node for the graph g, and a literal for the position p.
  A tuple with a literal as graph gives no quad (section 4), so its blank nodes are in no dataset.

So two scopes never share a blank node, which keeps apart the blank nodes of two mappings in one query, and neither do two graphs.

## 6. Errors that stop the mapping

The paper and RML-Core disagree on what an invalid value does.
Take a subject map with `rml:reference "url"` and a record whose url contains a space, so the generated IRI is invalid.

* In the paper, `toIRI` gives ϵ there. That tuple gives no quad, and the mapping goes on to generate all other quads.
* RML-Core calls this a **data error**, and expects the whole mapping to fail.
  Its test cases mark such mappings as "Error expected", such as RMLTC0019b (an invalid IRI) and RMLTC0015b (an invalid language tag).

This implementation follows RML-Core:
an IRI or URI that is invalid, also after its base IRI, an ill-formed language tag, `rdf:langString` as datatype,
or a literal of a datatype map that is ill-typed, for the datatypes that RML-Core validates (`xsd:hexBinary`, `xsd:decimal`, `xsd:integer`, `xsd:double`, `xsd:boolean`, `xsd:date`, `xsd:time` and `xsd:dateTime`), stops the run.

What remains of the claim is this:

> **A run that succeeds gives exactly the dataset of section 4.**

If no function application hits a data error, the functions give the values of the RML algebra as this implementation defines them, so the plan gives the dataset of section 4.
If one does, the run fails, where the paper would only leave out the quads of that tuple. That is the difference that RML-Core asks for.

An engine need not evaluate every application, such as the other side of a join with an empty side.
A data error there goes unnoticed, which changes no output, as such a tuple gives no quad anyway.

## 7. Where the implementation deviates

* **Normalization** (step 1). The paper normalizes the mapping graph with SPARQL update queries (Appendix A), and Algorithm 1 reads the normalized graph.
  This implementation does not rewrite the mapping graph. It applies the same steps to its typed model of the mapping:
  * reading takes steps 1 to 4: classes become `rdf:type` quad maps, constant shortcuts become constant term maps, each predicate map is combined with each object map, and a referencing object map without join conditions takes the parent's subject map;
  * the rule `normalizeTriplesMap` takes steps 5 and 6: one normalized triples map per predicate-object combination and graph map.
    The thesis splits step 6 in two (its steps 6 and 7): the graph maps of a predicate-object map move to the subject map, and each triples map keeps one graph map.

  The result is the set of normalized triples maps that Algorithm 1 iterates over.
  A copied triples map shares its logical source and subject map with the original, and a referencing object map holds the logical source and subject map of its parent.
  Apart from the narrower source operators that the README lists, it gives the same relations as on the normalized graph.
  (In the paper's normalized graph, Query 5 even removes both from a parent with predicate-object maps.)
* **Translation** (step 1). [The README](./README.md#the-rml-algebra) lists the other changes for RML-Core, and the choices it leaves.
* **Algebra:**
  * A source operator can bind the position of each record, which `toRecordBNode` uses for a blank node map without expression (sections 2 and 5).
  * `toBNode` and `toRecordBNode` take the graph of the quad, which is extended first, as RML-Core scopes a blank node to its graph (section 5).
  * A constant relation is an operator (section 3), and a union has at least one operand.
  * The functions accept literals of any datatype.
  * `toURI` is added for `rml:URI`, which RML-Core checks for a valid URI (RFC 3986), where `toIRI` checks for a valid IRI (RFC 3987).
  * `toIRI` checks IRIs pragmatically, `toURI` checks the same and that all characters are ASCII, and `toUnsafeIRI` does not check them.
    All prepend the base IRI, as in Appendix B, to a value that is not valid by itself.
  * Data errors abort the run (section 6).
  * EqJoin does not match ϵ (section 3), which is not observable.
* **Lowering** (step 2): none. Its costs, such as each relation being evaluated twice (section 4), and templates without constants for views to match on, are tracked in [#26](https://github.com/jitsedesmet/comunica-feature-rml/issues/26).

The [RML-Core test cases](https://github.com/kg-construct/rml-core/tree/main/test-cases) check the composition of both steps: 81 of 82 pass, and RMLTC0002g is skipped (`yarn run spec` in [`engines/materialize-rml`](../../engines/materialize-rml)).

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
