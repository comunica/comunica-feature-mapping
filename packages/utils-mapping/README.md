# Comunica Mapping Utils

[![npm version](https://badge.fury.io/js/%40comunica%2Futils-mapping.svg)](https://www.npmjs.com/package/@comunica/utils-mapping)

Utilities shared by the Comunica mapping packages, which Comunica itself does not provide:

* `MappingSource`: The `SOURCE` operation of [`@traqula/algebra-rml-alpha`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/traqula-algebra-rml-alpha) as a Comunica operation, with metadata.
  `TypesMapping`, `MappingSourceReference`, `MappingAlgebraFactory`, `createConjunctiveFilter` and `WELL_FORMED_LANGUAGE_TAG` are those of that package.
* `isMappingSource`, `mapMappingSources`, `getMappingSourceVariables`: Recognize the `SOURCE` operations within an operation,
  replace them, and get the variables they bind.
* `IQuerySourceUnidentifiedLogicalSource`, `QUERY_SOURCE_TYPE_LOGICAL_SOURCE`, `isQuerySourceUnidentifiedLogicalSource`, `getUnidentifiedLogicalSource`:
  The description of the query source that a `SOURCE` operation is assigned to, of which the source type is any string.
* `IQuerySourceLogicalSource`, `isQuerySourceLogicalSource`, `identifyLogicalSource`: The query source of a logical source, and its identification,
  which fails as no actor supports a source type or reference formulation, also when actors of other sources, such as the hypermedia actor, accept its URL.
* `MAPPING_SOURCE_SELECTOR_SHAPE`: The selector shape of the query sources that evaluate `SOURCE` operations.
* `IQuerySourceView`, `isQuerySourceView`: A query source whose quads are defined by operations over other sources.
* `IQuerySourceLogicalSourceView`, `isQuerySourceLogicalSourceView`: A logical source whose records are defined by an operation over other sources, such as a SPARQL query.
* `QuerySourceBindingsOnly`: A query source that rejects construct, ask and update operations.
* `mapOperationVariables`: Renames the variables of an operation.
* `wrapPromisedBindingsStream`, `IBindingsStreamWithMetadata`: The stream of bindings that a query source is still preparing.
* `KeysQueryParseMapping`: The context keys of the RML query parser: `blankNodeScope`, `mappingDirectory` and `mappingMediaType`.
* `FUNCTION_INTERNAL_BLANK_NODE`, `FUNCTION_MAPPING_TO_IRI`, `FUNCTION_MAPPING_IRI_SAFE`, …:
  The names of the functions that the expressions of a mapping call.
  They start with `FUNCTION_MAPPING_PREFIX`, which is `internal://mapping/`, except for the blank node function, `internal://blank`.
  `MAPPING_FUNCTION_RANGES` gives the term types each of them gives.
* `concatenateMappingArguments`: Concatenates the string values of the arguments of such a function, which are the parts of a template or reference.
* `encodeForIri`, `encodeForUri`: The encodings of referenced values in `rml:IRI` and `rml:URI` templates.
* `IRI_VALUE_ENCODINGS`, `IriValueEncoding`: The encodings that `<internal://mapping/to-iri>` takes, by name:
  how each encodes referenced values, and if it checks the result as an IRI or a URI.
* `cpMetaOf`, `createTransformationContext`, …: The analysis of the variables an operation binds certainly and possibly,
  with the term types each can be bound to, and the helpers of the passes that rewrite operations by it,
  like `peelExtends`, `substituteTermInExpression` and `rewriteExistenceExpressionsOf`.

## Install

```bash
$ yarn add @comunica/utils-mapping
```
