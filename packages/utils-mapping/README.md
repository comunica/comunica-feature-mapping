# Comunica Mapping Utils

[![npm version](https://badge.fury.io/js/%40comunica%2Futils-mapping.svg)](https://www.npmjs.com/package/@comunica/utils-mapping)

Utilities shared by the Comunica mapping packages, which Comunica itself does not provide:

* `TypesMapping`: The types of the algebra operations that are specific to mappings.
* `MappingSource`, `MappingSourceReference`: The interfaces of the mapping source operation.
* `MappingAlgebraFactory`: A factory for the mapping source operation.
* `KeysQueryParseMapping`: The context keys of the RML query parser.
* `FUNCTION_INTERNAL_BLANK_NODE`, `FUNCTION_MAPPING_TO_IRI`, `FUNCTION_MAPPING_IRI_SAFE`, …:
  The names of the dedicated functions that the expressions of a mapping call, which start with `FUNCTION_MAPPING_PREFIX`, except for the blank node function.
* `encodeForIri`, `encodeForUri`: The encodings of referenced values in `rml:IRI` and `rml:URI` templates.

## Install

```bash
$ yarn add @comunica/utils-mapping
```
