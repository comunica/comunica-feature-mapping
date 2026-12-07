# Comunica Expression Function Mapping To IRI Function Factory Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-function-factory-expression-mapping-to-iri.svg)](https://www.npmjs.com/package/@comunica/actor-function-factory-expression-mapping-to-iri)

A [Function Factory](https://github.com/comunica/comunica/tree/master/packages/bus-function-factory) actor
that constructs the function `<internal://mapping/to-iri>`, with which [RML](https://w3id.org/rml/portal) mappings generate IRIs.

Its first argument is the base IRI, and the next ones are the parts of the value, of which it concatenates the string values.
The result is resolved against the base IRI, and the query fails if it is not a valid IRI.
It is the toIRI function of the [RML algebra](https://arxiv.org/abs/2503.10385) of the concatenated parts;
a template encodes its referenced values in its parts, such as with `<internal://mapping/iri-safe>`.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-function-factory-expression-mapping-to-iri
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-function-factory-expression-mapping-to-iri/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:function-factory/actors#expression-function-mapping-to-iri",
      "@type": "ActorFunctionFactoryExpressionMappingToIri"
    }
  ]
}
```
