# Comunica RML Utils

Utilities shared by the Comunica RML packages, which Comunica itself does not provide:

* `TypesRml`: The types of the RML-specific algebra operations.
* `RmlLogicalSource`, `RmlLogicalSourceReference`: The interfaces of the RML logical source operation.
* `createRmlLogicalSource`: A factory function for the RML logical source operation.
* `KeysQueryParseRml`: The context keys of the RML query parser.
* `FUNCTION_INTERNAL_BLANK_NODE`, `FUNCTION_RML_TO_IRI`, `FUNCTION_RML_ENCODE_FOR_IRI`:
  The names of the functions that the RML algebra expressions call.

## Install

```bash
$ yarn add @comunica/utils-rml
```
