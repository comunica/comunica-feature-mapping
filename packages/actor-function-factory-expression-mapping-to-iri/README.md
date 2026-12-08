# Comunica Expression Function Mapping To IRI Function Factory Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-function-factory-expression-mapping-to-iri.svg)](https://www.npmjs.com/package/@comunica/actor-function-factory-expression-mapping-to-iri)

A [Function Factory](https://github.com/comunica/comunica/tree/master/packages/bus-function-factory) actor
that constructs the function `<internal://mapping/to-iri>`, with which [RML](https://w3id.org/rml/portal) mappings generate IRIs.

Its first argument is the base IRI, its second the encoding of referenced values, and the next ones are the parts of the value in order.
A part that is a variable is a referenced value, and any other part, such as the fixed text of a template, is inserted as is.
The encoding is `iri` for `rml:IRI` templates (percent-encodes but keeps non-ASCII characters),
`uri` for `rml:URI` templates (as `ENCODE_FOR_URI`), `none` for a reference, of which the value is an IRI itself,
or `unsafe` for `rml:UnsafeIRI` and `rml:UnsafeURI`, which does not encode either.
A value that is not a valid IRI by itself is prepended with the base IRI, as [RML-Core](https://w3id.org/rml/core/spec) generates IRIs, which is not IRI resolution.
The query fails if the result is not a valid IRI, unless the encoding is `unsafe`: an unsafe value is not checked, and is prepended with the base IRI if it has no scheme.

It is the toIRI function of the [RML algebra](https://arxiv.org/abs/2503.10385), which can be fused with the concatenation and encoding of the parts of a template.
Both encoders, `encodeForIri` and `encodeForUri`, are in [`@comunica/utils-mapping`](https://github.com/jitsedesmet/comunica-feature-rml/tree/main/packages/utils-mapping).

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
