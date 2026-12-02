import { RmlAlgebra } from '../rmlAlgebra';
import { RmlVocabulary, XSD_STRING } from '../RmlVocabulary';
import type { RmlTranslateIndir } from './core';
import type { RmlExpressionMap, RmlExpressionMapRef, RmlExpressionMapTemplate, RmlTermMap } from './model';
import { isConstantMap, isReferenceMap, isTemplateText } from './modelUtils';
import type { RmlSourceAttributes } from './translateSources';

// Translating term maps into extend expressions, following Algorithm 3 of https://arxiv.org/abs/2503.10385.

/**
 * The function that encodes the referenced values of a template, if any.
 */
export type RmlValueEncoding = RmlAlgebra.Functions.IRI_SAFE | RmlAlgebra.Functions.URI_SAFE;

/**
 * Create the extend expression generating the terms of a term map, following Algorithm 3 (CreateExtExpr).
 * @param termMap The term map.
 * @param attributes The attribute of each reference of the source operator that the term map is evaluated on.
 * @return The extend expression, which gives ϵ if a referenced value is missing.
 * @example termMap, and the extend expression it gives, with a0 the attribute of "id" and a1 of "age"
 * ```text
 * rml:predicate ex:name                                → ex:name
 * [ rml:template "http://ex.org/{id}" ]               → toIRI(concat("http://ex.org/", iriSafe(a0)), "http://base.org/")
 * [ rml:reference "age" ]                              → a1, a literal with the natural datatype of the data
 * [ rml:reference "age" ; rml:datatype xsd:integer ]  → toLiteral(a1, xsd:integer)
 * [ rml:template "{id}" ; rml:language "en" ]          → toLangLiteral(concat(a0), "en")
 * [ rml:reference "id" ; rml:termType rml:BlankNode ] → toBNode(a0)
 * [ rml:template "{id}" ; rml:termType rml:UnsafeIRI ] → toUnsafeIRI(concat(a0), "http://base.org/")
 * ```
 */
export const translateTermMap:
RmlTranslateIndir<'translateTermMap', RmlAlgebra.Expression, [RmlTermMap, RmlSourceAttributes]> = {
  name: 'translateTermMap',
  fun: ({ SUBRULE }) => ({ algebraFactory, dataFactory }, termMap, attributes) => {
    // Line 1
    if (isConstantMap(termMap)) {
      return algebraFactory.createTermExpression(termMap.constant);
    }

    const { termType } = termMap;
    const createFunction = (name: RmlAlgebra.Functions, args: RmlAlgebra.Expression[]): RmlAlgebra.Expression =>
      algebraFactory.createFunctionExpression(name, args);

    // Lines 2 to 12, where RML-Core encodes the referenced values of an IRI or URI template
    let encoding: RmlValueEncoding | undefined;
    if (termType === RmlVocabulary.IRI) {
      encoding = RmlAlgebra.Functions.IRI_SAFE;
    } else if (termType === RmlVocabulary.URI) {
      encoding = RmlAlgebra.Functions.URI_SAFE;
    }
    const value = SUBRULE(translateValue, termMap, attributes, encoding);

    // Lines 13 to 17
    switch (termType) {
      case RmlVocabulary.BlankNode:
        return createFunction(RmlAlgebra.Functions.TO_BNODE, [ value ]);
      case RmlVocabulary.Literal: {
        const { literalMap } = termMap;
        if (literalMap) {
          return createFunction(
            literalMap.position === 'datatype' ?
              RmlAlgebra.Functions.TO_LITERAL :
              RmlAlgebra.Functions.TO_LANG_LITERAL,
            [ value, SUBRULE(translateTermMap, literalMap.termMap, attributes) ],
          );
        }
        // RML-Core: a referenced value keeps the natural datatype of the data, instead of becoming a string
        return isReferenceMap(termMap) ?
          value :
          createFunction(
            RmlAlgebra.Functions.TO_LITERAL,
            [ value, algebraFactory.createTermExpression(dataFactory.namedNode(XSD_STRING)) ],
          );
      }
      default:
        return createFunction(
          termType === RmlVocabulary.UnsafeIRI ? RmlAlgebra.Functions.TO_UNSAFE_IRI : RmlAlgebra.Functions.TO_IRI,
          [ value, algebraFactory.createTermExpression(dataFactory.literal(termMap.baseIRI)) ],
        );
    }
  },
};

/**
 * Create the extend expression of the value of a reference or template, before it becomes a term
 * (lines 2 to 12 of Algorithm 3).
 * @param expressionMap The reference or template.
 * @param attributes The attribute of each reference of the source operator.
 * @param encoding The function that encodes the referenced values of a template, if any.
 * @return The attribute of the reference, or the concatenation of the parts of the template.
 * @example expressionMap, and the extend expression it gives, with a0 the attribute of "first" and a1 of "last"
 * ```text
 * [ rml:reference "first" ]                       → a0
 * [ rml:template "{first} {last}" ]                → concat(a0, " ", a1)
 * [ rml:template "{first}" ], with iriSafe        → concat(iriSafe(a0))
 * ```
 */
export const translateValue: RmlTranslateIndir<
  'translateValue',
  RmlAlgebra.Expression,
  [RmlExpressionMapRef | RmlExpressionMapTemplate, RmlSourceAttributes, RmlValueEncoding?]
> = {
  name: 'translateValue',
  fun: () => ({ algebraFactory, dataFactory }, expressionMap, attributes, encoding) => {
    const createAttribute = (reference: string): RmlAlgebra.Expression =>
      algebraFactory.createAttributeExpression(attributes.get(reference)!);
    if (isReferenceMap(expressionMap)) {
      return createAttribute(expressionMap.reference);
    }

    const parts = expressionMap.template.map((part) => {
      if (isTemplateText(part)) {
        return algebraFactory.createTermExpression(dataFactory.literal(part.text));
      }
      const referencedValue = createAttribute(part.reference);
      return encoding ? algebraFactory.createFunctionExpression(encoding, [ referencedValue ]) : referencedValue;
    });
    return algebraFactory.createFunctionExpression(RmlAlgebra.Functions.CONCAT, parts);
  },
};

/**
 * Create the extend expression of the string value of the child or parent map of a join condition.
 * @param expressionMap The child or parent map.
 * @param attributes The attribute of each reference of the source operator it is evaluated on.
 * @return The constant, or the concatenation of the reference or the parts of the template.
 * @example expressionMap, and the extend expression it gives, with a0 the attribute of "id"
 * ```text
 * rml:child "id"                                  → concat(a0)
 * rml:childMap [ rml:template "p-{id}" ]          → concat("p-", a0)
 * ```
 */
export const translateJoinValue:
RmlTranslateIndir<'translateJoinValue', RmlAlgebra.Expression, [RmlExpressionMap, RmlSourceAttributes]> = {
  name: 'translateJoinValue',
  fun: ({ SUBRULE }) => ({ algebraFactory }, expressionMap, attributes) => {
    if (isConstantMap(expressionMap)) {
      return algebraFactory.createTermExpression(expressionMap.constant);
    }
    const value = SUBRULE(translateValue, expressionMap, attributes);
    // Values of different datatypes join on their lexical form, as the string of a reference
    return isReferenceMap(expressionMap) ?
      algebraFactory.createFunctionExpression(RmlAlgebra.Functions.CONCAT, [ value ]) :
      value;
  },
};
