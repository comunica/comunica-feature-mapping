# Comunica Term Function Mapping IRI Safe Function Factory Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-function-factory-term-mapping-iri-safe.svg)](https://www.npmjs.com/package/@comunica/actor-function-factory-term-mapping-iri-safe)

A [function factory](https://github.com/comunica/comunica/tree/master/packages/bus-function-factory) actor
that constructs a [term function](https://github.com/comunica/comunica/tree/master/packages/bus-function-factory/lib/ActorFunctionFactory.ts)
capable of evaluating `<internal://mapping/iri-safe>(?value)`, which computes the iriSafe function of the [RML algebra](https://arxiv.org/abs/2503.10385).
It percent-encodes the string value of its argument, except the characters that an IRI allows unencoded (`iunreserved` in [RFC 3987](https://www.rfc-editor.org/rfc/rfc3987#section-2.2)): letters, digits, `-`, `.`, `_`, `~` and most non-ASCII characters.
An `rml:IRI` template encodes its referenced values this way.
Unlike `ENCODE_FOR_URI`, it keeps non-ASCII characters.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-function-factory-term-mapping-iri-safe
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-function-factory-term-mapping-iri-safe/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:function-factory/actors#term-function-mapping-iri-safe",
      "@type": "ActorFunctionFactoryTermMappingIriSafe"
    }
  ]
}
```
