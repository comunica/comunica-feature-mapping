# Comunica Expression Function Mapping To Langstr Function Factory Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-function-factory-expression-mapping-to-langstr.svg)](https://www.npmjs.com/package/@comunica/actor-function-factory-expression-mapping-to-langstr)

A [Function Factory](https://github.com/comunica/comunica/tree/master/packages/bus-function-factory) actor
that constructs the function `<internal://mapping/to-langstr>`, with which [RML](https://w3id.org/rml/portal) mappings generate language-tagged strings.

Its first argument is the language tag, and the next ones are the parts of the value in order,
such as the fixed text and the referenced values of a template.
The string values of the parts are concatenated: `<internal://mapping/to-langstr>("en", "Hello ", ?name)` gives `"Hello Alice"@en` if `?name` is `"Alice"`.
The query fails if the language tag is not well-formed.
It replaces `STRLANG` over a `CONCAT` of `STR` calls, so that a literal needs a single function call.

The function declares the shape of the literal that a call gives, as an `IShapedExpressionFunction` of `@comunica/utils-mapping`:
its language, if that is a constant, and its parts as fixed text and holes.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-function-factory-expression-mapping-to-langstr
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-function-factory-expression-mapping-to-langstr/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:function-factory/actors#expression-function-mapping-to-langstr",
      "@type": "ActorFunctionFactoryExpressionMappingToLangstr"
    }
  ]
}
```
