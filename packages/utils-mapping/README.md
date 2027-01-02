# Comunica Mapping Utils

[![npm version](https://badge.fury.io/js/%40comunica%2Futils-mapping.svg)](https://www.npmjs.com/package/@comunica/utils-mapping)

Utilities shared by the Comunica mapping packages, which Comunica itself does not provide:

* `MappingSource`: The `SOURCE` operation of [`@traqula/algebra-rml-alpha`](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/traqula-algebra-rml-alpha) as a Comunica operation, with metadata.
  `TypesMapping`, `MappingSourceReference`, `MappingAlgebraFactory` and `createConjunctiveFilter` are those of that package.
* `isMappingSource`, `getMappingSources`, `mapMappingSources`, `getMappingSourceVariables`, `readsSameRecords`: Recognize the `SOURCE` operations within an operation,
  replace them, get the variables they bind, and check if two read the same records.
* `IQuerySourceUnidentifiedLogicalSource`, `QUERY_SOURCE_TYPE_LOGICAL_SOURCE`, `isQuerySourceUnidentifiedLogicalSource`:
  The description of the query source that a `SOURCE` operation is assigned to.
* `IQuerySourceView`, `getView`, `getOperationView`: A query source whose quads are defined by operations over other sources,
  and the view that a source is, or that an operation is assigned to.
* `QuerySourceBindingsOnly`: A query source that rejects construct, ask and update operations.
* `mapOperationVariables`: Renames the variables of an operation.
* `Word`, `wordsMayBeEqual`: Words are strings with variables, such as the values that a template gives.
  `wordsMayBeEqual` solves the word equation of two words, taking a variable that occurs twice as two,
  so that false is exact and true may not be.
* `KnownBinding`, `getKnownBindings`, `getKnownBinding`, `getKnownBindingOfTerm`, `knownBindingsMayBeEqual`:
  What the variables of an operation, an expression or a term are known to be: IRIs or literals of some kinds and words,
  such as those of a call of `to-iri`, `to-literal` or `to-langstr` or of a reference, or another constant; and whether two may be the same term.
  `getTermsWithStringValue` gives the terms with a given string value that a value may be.
  `getKnownBindings` walks from an operation to the `BIND`s, `VALUES` and mapping sources below it, through every operation that only passes solutions on.
* `wrapPromisedBindingsStream`, `IBindingsStreamWithMetadata`: The stream of bindings that a query source is still preparing.
* `KeysQueryParseMapping`: The context keys of the RML query parser: `blankNodeScope`, `mappingDirectory` and `mappingMediaType`.
* `FUNCTION_INTERNAL_BLANK_NODE`, `FUNCTION_MAPPING_TO_IRI`, `FUNCTION_MAPPING_IRI_SAFE`, …:
  The names of the functions that the expressions of a mapping call.
  They start with `FUNCTION_MAPPING_PREFIX`, which is `internal://mapping/`, except for the blank node function, `internal://blank`.
  `MAPPING_FUNCTION_SIGNATURES` gives the term types each of them takes and gives.
* `concatenateMappingArguments`: Concatenates the string values of the arguments of such a function, which are the parts of a template or reference.
* `encodeForIri`, `encodeForUri`: The encodings of referenced values in `rml:IRI` and `rml:URI` templates.
* `IRI_VALUE_ENCODINGS`, `IriValueEncoding`: The encodings that `<internal://mapping/to-iri>` takes, by name:
  how each encodes referenced values, and if it checks the result as an IRI or a URI.
* `toAbsoluteIri`, `getIriValueEncoding`, `getValuesEncodedAs`: Makes the value of `to-iri` an absolute IRI,
  gets an encoding by name, and decodes an encoded referenced value.
* `TermGenerator`, `getTermGenerator`, `generateTerm`, `solveStringValuesGeneratingTerm`: Reads a call of `to-iri`, `to-literal` or `to-langstr`
  as fixed text, variable parts and opaque parts, gives the kind of term it generates (`getGeneratedTermKind`),
  generates its term as the function does, and solves the string values its variables and opaque parts must have for a term,
  such as `"2"` for `?id` in `http://ex.org/{id}` and `<http://ex.org/2>`.
  An opaque part (`IOpaqueValuePart`) is any other argument, such as a nested call, whose string value is inserted as is.
  `sameTermsHaveSamePartTexts` checks if two generators give the same term only where their parts have the same texts,
  which `getPartTextsGeneratingTerm` and `generateTermOfPartTexts` convert a term into and back.
  `checkLiteralDatatype`, `checkLiteralLexicalForm` (by `isWellTyped`) and `toLanguageTag` are the checks the functions and `generateTerm` share.
  `getStringValue` reads the string value of a term as they and STR do.
  `getToIriPartText` gives the text `to-iri` inserts for a term written in place of a part it encodes,
  and `getConstantGeneratedTerm` the term of a call of fixed text only, with which `substituteInExpression` folds it.
* `BindingClusterSet`: The groups of variables that an operation binds to the same term, as a congruence closure over its BINDs and `sameTerm` conditions:
  calls of one function on equal arguments are equal, and equal triple terms or templates that split in one way have equal parts.
  `getGroupOfExpression` gives the group of the value of an expression, also of one over the variables of another operation that map onto groups.
  It extends `TermClusterSet`, a union-find whose groups have a representative and may be a term or a shape of other groups,
  as the groups of an `AssertionConjunction` do.
* `cpMetaOf`, `createTransformationContext`, …: The analysis of the variables an operation binds certainly and possibly,
  with the term types each can be bound to, and the helpers of the passes that rewrite operations by it,
  like `peelExtends`, `substituteTermInExpression` and `rewriteExistenceExpressionsOf`.

## Install

```bash
$ yarn add @comunica/utils-mapping
```
