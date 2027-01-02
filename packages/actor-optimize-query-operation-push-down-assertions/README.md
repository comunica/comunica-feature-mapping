# Comunica Push Down Assertions Optimize Query Operation Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-optimize-query-operation-push-down-assertions.svg)](https://www.npmjs.com/package/@comunica/actor-optimize-query-operation-push-down-assertions)

An [Optimize Query Operation](https://github.com/comunica/comunica/tree/master/packages/bus-optimize-query-operation) actor
that pushes every filter asserting something of variables as deep as the plan allows:
`sameTerm(?x, c)` fixes a variable to a term, `sameTerm(?x, ?y)` equates two, and `isIRI(?x) || isBLANK(?x)` confines one to some term types.
Pushed down, an assertion substitutes into patterns, prunes VALUES rows, empties UNION operands, and turns an OPTIONAL into a join.
An assertion fixing the name of a GRAPH or SERVICE selects that graph or endpoint. A SILENT SERVICE keeps `bound(?x)` of one asserted variable above it, as endpoint failure gives the solution binding nothing.
An assertion that the operation below already guarantees, which [`@comunica/utils-mapping`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/utils-mapping) computes, is dropped.
A filter with a `sameTerm` whose operands are never the same term, such as an IRI template with another path than the asserted IRI, is empty.
An assertion on the term a template generates becomes a condition on the string values of its references: `sameTerm(?stop, <http://ex.org/stops/2>)` over `BIND(<internal://mapping/to-iri>(…, "http://ex.org/stops/", ?id) AS ?stop)` becomes `sameTerm(STR(?id), "2")`,
and so does a `STR(?id) = "2"` of the query.
Such a condition is an assertion of its own where the operation below decides the term: `sameTerm(?id, "2")` where `?id` is an `xsd:string` literal,
or where only one natural datatype of its reference admits that text, as `xsd:string` is the only one of JSON that admits `"stop 2"`. If none does, the filter is empty.
An opaque part, such as a nested call, gets a condition on its string value too.
A condition that is no assertion, such as `STR(?o) = "stop 2"` over patterns of several mappings, goes into the union branches below it where it becomes an assertion, or that it empties. It also stays on top if another branch does not decide it.
The term that a join operand binds a key to in every solution, also through copies and calls on constants, is asserted on the operands it is joined with, where the pushdown writes it into a pattern, VALUES or BIND or brings it to a `SOURCE`, rather than leaving a filter above a SLICE or aggregate.
Last, it empties each union branch and join operand that has no solutions, or that binds a join key to another term type or template than every branch of an operand it is joined with.
Both take the left operand of an `OPTIONAL` or `MINUS` for its right operand only.

After [`@comunica/actor-optimize-query-operation-unfold-view-sources`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-optimize-query-operation-unfold-view-sources),
it drops the term type test that the unfolding puts on a head variable whose mapping function already gives a term of that type.
It also empties the view definitions of a pattern that never join with those of the other patterns.
In a materialization, it drops the `BOUND` tests on the join keys of a lowered mapping.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-optimize-query-operation-push-down-assertions
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-optimize-query-operation-push-down-assertions/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:optimize-query-operation/actors#push-down-assertions",
      "@type": "ActorOptimizeQueryOperationPushDownAssertions"
    }
  ]
}
```
