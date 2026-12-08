# Comunica Mapping Utils

[![npm version](https://badge.fury.io/js/%40comunica%2Futils-mapping.svg)](https://www.npmjs.com/package/@comunica/utils-mapping)

Utilities shared by the Comunica mapping packages, which Comunica itself does not provide:

* `TypesMapping`: The types of the algebra operations that are specific to mappings.
* `MappingSource`, `MappingLogicalSource`, `MappingSourceReference`: The interfaces of the mapping source operation, the `SOURCE` operation of [`algebra-equivalence.md`](../actor-query-parse-rml/algebra-equivalence.md#2-the-source-operation), which names its logical source.
* `isMappingSource`, `getLogicalSourceKey`: Recognizing a mapping source operation, and the key of the data that its logical source reads.
* `MappingAlgebraFactory`: A factory for the mapping source operation, and for filters on several conditions.
* `IQuerySourceUnidentifiedLogicalSource`, `QUERY_SOURCE_TYPE_LOGICAL_SOURCE`, `isQuerySourceUnidentifiedLogicalSource`:
  The description of the query source that a mapping source operation is assigned to.
* `IQuerySourceView`, `isQuerySourceView`: A query source whose quads are defined by operations over other sources.
* `QuerySourceBindingsOnly`: A query source that rejects construct, ask and update operations.
* `mapOperationVariables`: Renaming the variables of operations.
* `wrapPromisedBindingsStream`, `IBindingsStreamWithMetadata`: The stream of bindings that a query source is still preparing.
* `KeysQueryParseMapping`: The context keys of the RML query parser.
* `FUNCTION_INTERNAL_BLANK_NODE`, `FUNCTION_MAPPING_TO_IRI`, `FUNCTION_MAPPING_IRI_SAFE`, …:
  The names of the dedicated functions that the expressions of a mapping call, which start with `FUNCTION_MAPPING_PREFIX`, except for the blank node function.
* `encodeForIri`, `encodeForUri`: The encodings of referenced values in `rml:IRI` and `rml:URI` templates.
* `IRI_VALUE_ENCODINGS`, `IriValueEncoding`: The encodings that `<internal://mapping/to-iri>` takes, by name: how each encodes referenced values,
  and if it checks the result as an IRI or a URI.

## Install

```bash
$ yarn add @comunica/utils-mapping
```
