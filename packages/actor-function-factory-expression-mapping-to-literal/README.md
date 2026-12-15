# Comunica Expression Function Mapping To Literal Function Factory Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-function-factory-expression-mapping-to-literal.svg)](https://www.npmjs.com/package/@comunica/actor-function-factory-expression-mapping-to-literal)

A [Function Factory](https://github.com/comunica/comunica/tree/master/packages/bus-function-factory) actor
that constructs the function `<internal://mapping/to-literal>`, with which [RML](https://w3id.org/rml/portal) mappings generate typed literals.

Its first argument is the datatype IRI, and the next ones are the parts of the value in order,
such as the fixed text and the referenced values of a template.
The string values of the parts are concatenated: `<internal://mapping/to-literal>(xsd:integer, ?age)` gives `"30"^^xsd:integer` if `?age` is `"30"`.
It replaces `STRDT` over a `CONCAT` of `STR` calls, so that a literal needs a single function call.

The function declares one simpler expression for calls of itself, as an `ISimplifiableExpressionFunction`:
`<internal://mapping/to-literal>(xsd:string, ?x)` is `STR(?x)`.
An `xsd:string` of several parts has none, as equal results do not have equal parts.

It also declares the shape of the literal that a call gives, as an `IShapedExpressionFunction`:
its datatype, and its parts as fixed text and holes, each with the text `STR(part)`.
Whoever solves the equation between two such shapes knows when two calls never give the same literal, and when they do so only for equal parts.

The query fails on an ill-typed literal, of which the value is not in the lexical space of its datatype.
This only holds for the datatypes that [RML-Core](https://w3id.org/rml/core/spec) validates:
`xsd:hexBinary`, `xsd:decimal`, `xsd:integer`, `xsd:double`, `xsd:boolean`, `xsd:date`, `xsd:time` and `xsd:dateTime`.
The value is the natural lexical form of the source, which [RML-Core does not convert](https://w3id.org/rml/core/spec#datatype-override-mapping-of-source-values) to the datatype:
the JSON number `1.5` is the `xsd:double` `1.5E0`, which is ill-typed as an `xsd:decimal`.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-function-factory-expression-mapping-to-literal
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-function-factory-expression-mapping-to-literal/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:function-factory/actors#expression-function-mapping-to-literal",
      "@type": "ActorFunctionFactoryExpressionMappingToLiteral"
    }
  ]
}
```
