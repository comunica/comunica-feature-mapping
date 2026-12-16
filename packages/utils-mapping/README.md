# Comunica Mapping Utils

[![npm version](https://badge.fury.io/js/%40comunica%2Futils-mapping.svg)](https://www.npmjs.com/package/@comunica/utils-mapping)

Utilities shared by the Comunica mapping packages, which Comunica itself does not provide:

* `MappingSource`: The `SOURCE` operation of [`@traqula/algebra-rml-alpha`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/traqula-algebra-rml-alpha) as a Comunica operation, with metadata.
  `TypesMapping`, `MappingSourceReference`, `MappingAlgebraFactory`, `createConjunctiveFilter` and `WELL_FORMED_LANGUAGE_TAG` are those of that package.
* `isMappingSource`, `getMappingSources`, `mapMappingSources`, `getMappingSourceVariables`, `readsSameRecords`: Recognize the `SOURCE` operations within an operation,
  replace them, get the variables they bind, and check if two read the same records.
* `IQuerySourceUnidentifiedLogicalSource`, `QUERY_SOURCE_TYPE_LOGICAL_SOURCE`, `isQuerySourceUnidentifiedLogicalSource`:
  The description of the query source that a `SOURCE` operation is assigned to.
* `IQuerySourceView`, `isQuerySourceView`: A query source whose quads are defined by operations over other sources.
* `QuerySourceBindingsOnly`: A query source that rejects construct, ask and update operations.
* `mapOperationVariables`: Renames the variables of an operation.
* `wrapPromisedBindingsStream`, `IBindingsStreamWithMetadata`: The stream of bindings that a query source is still preparing.
* `KeysQueryParseMapping`: The context keys of the RML query parser: `blankNodeScope`, `mappingDirectory` and `mappingMediaType`.
* `FUNCTION_INTERNAL_BLANK_NODE`, `FUNCTION_MAPPING_TO_IRI`, `FUNCTION_MAPPING_IRI_SAFE`, …:
  The names of the functions that the expressions of a mapping call.
  They start with `FUNCTION_MAPPING_PREFIX`, which is `internal://mapping/`, except for the blank node function, `internal://blank`.
  `MAPPING_FUNCTION_SIGNATURES` gives the term types each of them takes and gives.
* `ISimplifiableExpressionFunction`, `isSimplifiableExpressionFunction`: A function that declares simpler expressions for calls of itself,
  so that whoever rewrites its calls hard-codes nothing about it.
* `ITermShape`, `createTermShape`, `getTermShapeOfTerm`: The shape of a term: its term type, its datatype or language, and its text as fixed text and holes.
  A hole can give the expression of its text, and the characters it can hold.
* `IShapedExpressionFunction`, `isShapedExpressionFunction`, `createCallShapeDescriber`: A function that declares the shape of the terms that its calls give.
* `solveTermShapeEquation`: Solves the word equation between two shapes, if the answer is plain: the shapes are never the same term,
  or they are the same term exactly if their holes are pairwise equal. Any other equation is undecided.
* `resolveCalledFunctions`: Resolves the functions that operations call and that declare a given fact.
* `describeMappingArguments`: Describes the arguments of such a function as fixed text and holes.
* `concatenateMappingArguments`: Concatenates the string values of the arguments of such a function, which are the parts of a template or reference.
* `encodeForIri`, `encodeForUri`: The encodings of referenced values in `rml:IRI` and `rml:URI` templates.
* `IRI_VALUE_ENCODINGS`, `IriValueEncoding`: The encodings that `<internal://mapping/to-iri>` takes, by name:
  how each encodes referenced values, and if it checks the result as an IRI or a URI.
* `cpMetaOf`, `createTransformationContext`, …: The analysis of the variables an operation binds certainly and possibly,
  with the term types and term shapes each can be bound to, and the helpers of the passes that rewrite operations by it,
  like `peelExtends`, `substituteTermInExpression` and `rewriteExistenceExpressionsOf`.

## Install

```bash
$ yarn add @comunica/utils-mapping
```
