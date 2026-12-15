# Comunica Expression Function Mapping To IRI Function Factory Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-function-factory-expression-mapping-to-iri.svg)](https://www.npmjs.com/package/@comunica/actor-function-factory-expression-mapping-to-iri)

A [Function Factory](https://github.com/comunica/comunica/tree/master/packages/bus-function-factory) actor
that constructs the function `<internal://mapping/to-iri>`, with which [RML](https://w3id.org/rml/portal) mappings generate IRIs.

Its first argument is the base IRI, its second the encoding, and the next ones are the parts of the value in order.
A part that is a variable is a referenced value.
Any other part, such as the fixed text of a template, is inserted as is.
The encoding says how referenced values are encoded, and what the result is checked to be:

| Encoding | Encodes referenced values | Checks the result as | Used for |
|---|---|---|---|
| `iri` | percent-encodes, but keeps non-ASCII characters | IRI | `rml:IRI` templates |
| `uri` | as `ENCODE_FOR_URI` | URI | `rml:URI` templates |
| `unencoded-iri` | no | IRI | `rml:IRI` references, of which the value is an IRI itself |
| `unencoded-uri` | no | URI | `rml:URI` references, of which the value is a URI itself |
| `unsafe` | no | nothing | `rml:UnsafeIRI` and `rml:UnsafeURI` |

A value that is not valid by itself is prepended with the base IRI, as [RML-Core](https://w3id.org/rml/core/spec) generates IRIs. This is not IRI resolution.
The query fails if the result is not valid either.
An unsafe value is not checked, and is prepended with the base IRI if it has no scheme.
The function declares the shape of the IRI that a call gives, as an `IShapedExpressionFunction` of `@comunica/utils-mapping`:
its parts as fixed text and holes, after the base IRI if the fixed start of the value cannot become a scheme.
A hole of an encoded value holds only the characters that its encoding gives, so `/` splits the template `{a}/{b}` in one way.
A call declares no shape if a referenced value decides whether its value is relative, as in `{scheme}://example.org/`.

For example, with `?id` bound to `"a b"`:

```text
<internal://mapping/to-iri>("http://example.org/", "iri", "person/", ?id)     gives <http://example.org/person/a%20b>
<internal://mapping/to-iri>("http://example.org/", "unsafe", "person/", ?id)  gives <http://example.org/person/a b>
<internal://mapping/to-iri>("http://example.org/", "unencoded-iri", ?id)      fails on the invalid IRI 'http://example.org/a b'
```

The check is pragmatic: a valid IRI has a scheme, and none of the characters that Turtle forbids in an IRI, such as a space.
A valid URI is such an IRI of ASCII characters only.

It is the toIRI and toURI function of the [RML algebra](https://arxiv.org/abs/2503.10385), fused with the concatenation and encoding of the parts of a template,
so that a template needs a single function call.
Both encoders, `encodeForIri` and `encodeForUri`, are in [`@comunica/utils-mapping`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/utils-mapping).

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
