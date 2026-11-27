# Comunica Expression Function RML Template IRI Function Factory Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-function-factory-expression-rml-template-iri.svg)](https://www.npmjs.com/package/@comunica/actor-function-factory-expression-rml-template-iri)

A [Function Factory](https://github.com/comunica/comunica/tree/master/packages/bus-function-factory) actor
that constructs the function `<internal://rml/template-iri>`, which generates the IRI of an RML template in a single call.

Its first argument is the base IRI, and the next ones are the parts of the template in order:
a term is fixed text, and a variable is a reference of which the value is percent-encoded.
The result is resolved against the base IRI, and the query fails if it is not a valid IRI.

It gives the same IRI as `<internal://rml/to-iri>` over a `CONCAT` of the parts,
with `<internal://rml/encode-for-iri>` around the references, but with one function call instead of one per part.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-function-factory-expression-rml-template-iri
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-function-factory-expression-rml-template-iri/^5.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:function-factory/actors#expression-function-rml-template-iri",
      "@type": "ActorFunctionFactoryExpressionRmlTemplateIri"
    }
  ]
}
```
