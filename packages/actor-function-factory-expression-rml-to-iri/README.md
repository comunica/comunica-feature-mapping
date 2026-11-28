# Comunica Expression Function RML To IRI Function Factory Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-function-factory-expression-rml-to-iri.svg)](https://www.npmjs.com/package/@comunica/actor-function-factory-expression-rml-to-iri)

A [Function Factory](https://github.com/comunica/comunica/tree/master/packages/bus-function-factory) actor
that constructs the function `<internal://rml/to-iri>`, with which [RML](https://w3id.org/rml/portal) mappings generate IRIs.

Its first argument is the base IRI, and the next ones are the parts of the value in order.
A part that is a variable is a reference in a template, of which the value is percent-encoded.
Any other part is inserted as is, such as the fixed text of a template or the value of a reference.
The result is resolved against the base IRI, and the query fails if it is not a valid IRI.

It is the toIRI function of the [RML algebra](https://arxiv.org/abs/2503.10385),
fused with the concatenation and encoding of the parts of a template, so that a template needs a single function call.
The package also exports `encodeForIri`, which keeps non-ASCII characters, unlike `ENCODE_FOR_URI`.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-function-factory-expression-rml-to-iri
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-function-factory-expression-rml-to-iri/^5.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:function-factory/actors#expression-function-rml-to-iri",
      "@type": "ActorFunctionFactoryExpressionRmlToIri"
    }
  ]
}
```
