import type { RmlExpressionMap, RmlExpressionMapRef, RmlExpressionMapTemplate, RmlTermMap } from '../readRdf';
import { isConstantMap, isRecordBlankNodeMap, isReferenceMap, isTemplateText } from '../readRdf';
import { RmlAlgebra } from '../rmlAlgebra';
import { RmlVocabulary, XSD_STRING } from '../RmlVocabulary';
import type { RmlTranslateIndir } from './core';
import type { RmlSourceAttributes } from './translateSources';

// Translating term maps into extend expressions, following Algorithm 3 of https://arxiv.org/abs/2503.10385.

/**
 * The function that encodes the referenced values of a template, per term type that needs one.
 */
const TEMPLATE_ENCODINGS: Partial<Record<string, RmlValueEncoding>> = {
  [RmlVocabulary.IRI]: RmlAlgebra.Functions.IRI_SAFE,
  [RmlVocabulary.URI]: RmlAlgebra.Functions.URI_SAFE,
};

/**
 * A function that encodes the referenced values of a template.
 */
export type RmlValueEncoding = RmlAlgebra.Functions.IRI_SAFE | RmlAlgebra.Functions.URI_SAFE;

/**
 * Create the extend expression of the terms of a term map, following Algorithm 3 (CreateExtExpr).
 * @param termMap The term map.
 * @param attributes The attribute of each reference of the source operator the term map is evaluated on.
 * @return The extend expression.
 */
export const translateTermMap:
RmlTranslateIndir<'translateTermMap', RmlAlgebra.Expression, [RmlTermMap, RmlSourceAttributes]> = {
  name: 'translateTermMap',
  fun: ({ SUBRULE }) => ({ algebraFactory, dataFactory }, termMap, attributes) => {
    // Line 1
    if (isConstantMap(termMap)) {
      return algebraFactory.createTermExpression(termMap.constant);
    }

    // A blank node map without expression gives a fresh blank node per record
    if (isRecordBlankNodeMap(termMap)) {
      return algebraFactory.createFunctionExpression(RmlAlgebra.Functions.TO_RECORD_BNODE, [
        algebraFactory.createTermExpression(dataFactory.literal(termMap.recordBlankNodeOf)),
        algebraFactory.createAttributeExpression(attributes.record!),
      ]);
    }

    // Lines 2 to 12
    const { termType } = termMap;
    const value = SUBRULE(translateValue, termMap, attributes, TEMPLATE_ENCODINGS[termType]);

    // Lines 13 to 17
    switch (termType) {
      case RmlVocabulary.BlankNode:
        return algebraFactory.createFunctionExpression(RmlAlgebra.Functions.TO_BNODE, [ value ]);
      case RmlVocabulary.Literal: {
        const { literalMap } = termMap;
        if (literalMap) {
          return algebraFactory.createFunctionExpression(
            literalMap.position === 'datatype' ? RmlAlgebra.Functions.TO_LITERAL : RmlAlgebra.Functions.TO_LANG_LITERAL,
            [ value, SUBRULE(translateTermMap, literalMap.termMap, attributes) ],
          );
        }
        // A referenced value keeps its natural datatype
        return isReferenceMap(termMap) ?
          value :
          algebraFactory.createFunctionExpression(
            RmlAlgebra.Functions.TO_LITERAL,
            [ value, algebraFactory.createTermExpression(dataFactory.namedNode(XSD_STRING)) ],
          );
      }
      default:
        return algebraFactory.createFunctionExpression(
          termType === RmlVocabulary.UnsafeIRI ? RmlAlgebra.Functions.TO_UNSAFE_IRI : RmlAlgebra.Functions.TO_IRI,
          [ value, algebraFactory.createTermExpression(dataFactory.literal(termMap.baseIRI)) ],
        );
    }
  },
};

/**
 * Create the extend expression of the value of a reference or template (lines 2 to 12 of Algorithm 3).
 * @param expressionMap The reference or template.
 * @param attributes The attribute of each reference of the source operator.
 * @param encoding The function that encodes the referenced values of a template, if any.
 * @return The attribute of the reference, or the concatenation of the parts of the template.
 */
export const translateValue: RmlTranslateIndir<
  'translateValue',
  RmlAlgebra.Expression,
  [RmlExpressionMapRef | RmlExpressionMapTemplate, RmlSourceAttributes, RmlValueEncoding?]
> = {
  name: 'translateValue',
  fun: () => ({ algebraFactory, dataFactory }, expressionMap, attributes, encoding) => {
    const createAttribute = (reference: string): RmlAlgebra.Expression =>
      algebraFactory.createAttributeExpression(attributes.references.get(reference)!);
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
 * @return The string value of the constant, or the concatenation of the reference or the parts of the template.
 */
export const translateJoinValue:
RmlTranslateIndir<'translateJoinValue', RmlAlgebra.Expression, [RmlExpressionMap, RmlSourceAttributes]> = {
  name: 'translateJoinValue',
  fun: ({ SUBRULE }) => ({ algebraFactory, dataFactory }, expressionMap, attributes) => {
    if (isConstantMap(expressionMap)) {
      return algebraFactory.createTermExpression(dataFactory.literal(expressionMap.constant.value));
    }
    const value = SUBRULE(translateValue, expressionMap, attributes);
    return isReferenceMap(expressionMap) ?
      algebraFactory.createFunctionExpression(RmlAlgebra.Functions.CONCAT, [ value ]) :
      value;
  },
};
