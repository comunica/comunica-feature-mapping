# Comunica RML Query Source Identify Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-query-source-identify-rml.svg)](https://www.npmjs.com/package/@comunica/actor-query-source-identify-rml)

A [Query Source Identify](https://github.com/comunica/comunica/tree/master/packages/bus-query-source-identify) actor
that identifies an [RML](https://w3id.org/rml/portal) mapping as a view with the quads that the mapping generates.
The quads are not materialized: a quad pattern over the view is unfolded into the operations of the mapping
that generate the matching quads, over the logical sources of the mapping.

It handles the query sources of type `rml`, with the URL or path of a mapping as value:

```typescript
{ type: 'rml', value: 'https://example.org/mapping.ttl' }
```

`IQuerySourceUnidentifiedRml` has the optional entries of such a source, `baseIRI` and `blankNodeScope`,
which [`@comunica/query-sparql-rml`](https://github.com/comunica/comunica-feature-mapping/tree/main/engines/query-sparql-rml#usage) describes.

**Identifying.** The mapping is fetched as a document, with the context of the source.
It is then parsed as a query in the language `rml` over the Query Parse bus.
The RML query parse actor of the engine, such as [`@comunica/actor-query-parse-rml`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-query-parse-rml), thus decides how a mapping is read and translated.
The constructs of the operation that this gives define the view, with a view definition per quad of their templates.
The mapping is parsed in the media type it is fetched with, or else that of the extension of its URL.
The directory of its URL is its mapping directory.

**Optimizing.** Each view definition is optimized once, as a construct of its own, over the Optimize Query Operation bus,
so that the patterns unfolded over it start from what the optimizers derive, such as a constant head, and the view definitions that generate nothing are dropped.
The query sources of the context are left out, as identifying them is what identifies the mapping.
A view definition only tests the term types of its head where its body does not guarantee them.
Identified sources are cached, so this happens once per mapping, not once per query.

**Unfolding.** The patterns of a query are unfolded while it is optimized, by
[`@comunica/actor-optimize-query-operation-unfold-view-sources`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/actor-optimize-query-operation-unfold-view-sources).
Other patterns are unfolded when they are evaluated, such as those of recursive property paths.
Non-recursive paths become patterns before the unfolding, in engines with `@comunica/actor-optimize-query-operation-path-to-patterns`.
A pattern over the default graph also matches the quads of named graphs if the context sets `unionDefaultGraph`.
A blank node is identified by its scope and the value it is generated from, so it needs no skolemization.

**Logical sources.** What a mapping can make the engine read depends on where the mapping is:

* A mapping that is a local file is trusted.
  Its logical sources can be local files, and are read with the context of its source, such as credentials.
* The logical sources of any other mapping can not be local files.
  Only those on the origin of the mapping are read with the context of its source.

For example, the mapping `https://example.org/mapping.ttl`, with credentials in the context of its source,
reads `https://example.org/people.csv` with those credentials, and `https://other.org/cities.csv` without them.
It fails on `/data/people.csv`.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-query-source-identify-rml
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-query-source-identify-rml/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:query-source-identify/actors#rml",
      "@type": "ActorQuerySourceIdentifyRml",
      "mediatorDereference": { "@id": "urn:comunica:default:dereference/mediators#main" },
      "mediatorQueryParse": { "@id": "urn:comunica:default:query-parse/mediators#main" },
      "mediatorOptimizeQueryOperation": { "@id": "urn:comunica:default:optimize-query-operation/mediators#main" },
      "mediatorQueryOperation": { "@id": "urn:comunica:default:query-operation/mediators#main" },
      "beforeActors": { "@id": "urn:comunica:default:query-source-identify/actors#hypermedia" }
    }
  ]
}
```

### Config Parameters

* `mediatorDereference`: A mediator over the [Dereference bus](https://github.com/comunica/comunica/tree/master/packages/bus-dereference).
* `mediatorQueryParse`: A mediator over the [Query Parse bus](https://github.com/comunica/comunica/tree/master/packages/bus-query-parse), with an actor that parses queries in the language `rml`.
* `mediatorOptimizeQueryOperation`: A mediator over the [Optimize Query Operation bus](https://github.com/comunica/comunica/tree/master/packages/bus-optimize-query-operation).
* `mediaMappings`: (optional) The media type per extension, for a mapping that is fetched without a media type, such as a file. By default, it has the extensions of the RDF serializations.
* `mediatorQueryOperation`: A mediator over the [Query Operation bus](https://github.com/comunica/comunica/tree/master/packages/bus-query-operation).
* `beforeActors`: The hypermedia actor accepts any URL, so this actor must come before it.
