import type { Algebra } from '@comunica/utils-algebra';
import { FUNCTION_INTERNAL_BLANK_NODE, FUNCTION_RML_TEMPLATE_IRI, FUNCTION_RML_TO_IRI } from '@comunica/utils-rml';
import { parseRmlTemplate } from '../RmlTemplate';
import { RmlVocabulary } from '../RmlVocabulary';
import type { RmlAlgebraIndir } from './core';
import type { RmlExpressionMap, RmlTermMap } from './model';
import type { RmlLogicalSourceReferences } from './RmlLogicalSourceReferences';

/**
 * Create the expression generating the string value of an expression map.
 * @param expressionMap The expression map.
 * @param references The references of the logical source, to which the references of the map are added.
 * @param encodeTemplateValue Encodes a referenced value before it is inserted in a template, if given.
 * @return An expression that errors if a referenced value is missing.
 * @throws Error if the template of the expression map is invalid.
 */
export const translateExpressionMap: RmlAlgebraIndir<
  'translateExpressionMap',
  Algebra.Expression,
  [RmlExpressionMap, RmlLogicalSourceReferences, ((value: Algebra.Expression) => Algebra.Expression)?]
> = {
  name: 'translateExpressionMap',
  fun: () => ({ algebraFactory, dataFactory }, expressionMap, references, encodeTemplateValue = value => value) => {
    if ('constant' in expressionMap) {
      return algebraFactory.createTermExpression(expressionMap.constant);
    }
    const createReferenceExpression = (reference: string): Algebra.Expression => algebraFactory
      .createOperatorExpression('str', [ algebraFactory.createTermExpression(references.getVariable(reference)) ]);
    if ('reference' in expressionMap) {
      return createReferenceExpression(expressionMap.reference);
    }
    const parts = parseRmlTemplate(expressionMap.template).map(part => 'text' in part ?
      algebraFactory.createTermExpression(dataFactory.literal(part.text)) :
      encodeTemplateValue(createReferenceExpression(part.reference)));
    return parts.length === 1 ? parts[0] : algebraFactory.createOperatorExpression('concat', parts);
  },
};

/**
 * Create the expression generating the term of a term map.
 * @param termMap The term map.
 * @param references The references of the logical source, to which the references of the term map are added.
 * @return An expression that errors if a referenced value is missing, so that no term is generated.
 * @throws Error if a template of the term map is invalid.
 */
export const translateTermMap:
RmlAlgebraIndir<'translateTermMap', Algebra.Expression, [RmlTermMap, RmlLogicalSourceReferences]> = {
  name: 'translateTermMap',
  fun: ({ SUBRULE }) => ({ algebraFactory, dataFactory }, termMap, references) => {
    if ('constant' in termMap) {
      return algebraFactory.createTermExpression(termMap.constant);
    }
    const createNamedExpression = (functionName: string, args: Algebra.Expression[]): Algebra.Expression =>
      algebraFactory.createNamedExpression(dataFactory.namedNode(functionName), args);
    const baseIRI = algebraFactory.createTermExpression(dataFactory.literal(termMap.baseIRI));

    // Referenced values must not change the structure of a generated IRI
    const encodeForUri = (value: Algebra.Expression): Algebra.Expression =>
      algebraFactory.createOperatorExpression('encode_for_uri', [ value ]);

    switch (termMap.termType) {
      case RmlVocabulary.IRI:
        // A single function generates the IRI of a template, and encodes its referenced values
        return 'template' in termMap ?
          createNamedExpression(FUNCTION_RML_TEMPLATE_IRI, [
            baseIRI,
            ...parseRmlTemplate(termMap.template).map(part => algebraFactory.createTermExpression('text' in part ?
              dataFactory.literal(part.text) :
              references.getVariable(part.reference))),
          ]) :
          createNamedExpression(FUNCTION_RML_TO_IRI, [ SUBRULE(translateExpressionMap, termMap, references), baseIRI ]);
      case RmlVocabulary.URI:
        return createNamedExpression(
          FUNCTION_RML_TO_IRI,
          [ SUBRULE(translateExpressionMap, termMap, references, encodeForUri), baseIRI ],
        );
      case RmlVocabulary.UnsafeIRI:
        return algebraFactory.createOperatorExpression('iri', [ SUBRULE(translateExpressionMap, termMap, references) ]);
      case RmlVocabulary.BlankNode:
        return createNamedExpression(
          FUNCTION_INTERNAL_BLANK_NODE,
          [ SUBRULE(translateExpressionMap, termMap, references) ],
        );
      default:
        if (termMap.datatype) {
          return algebraFactory.createOperatorExpression('strdt', [
            SUBRULE(translateExpressionMap, termMap, references),
            SUBRULE(translateTermMap, termMap.datatype, references),
          ]);
        }
        if (termMap.language) {
          return algebraFactory.createOperatorExpression('strlang', [
            SUBRULE(translateExpressionMap, termMap, references),
            SUBRULE(translateTermMap, termMap.language, references),
          ]);
        }
        // A referenced value keeps the natural datatype of the data
        return 'reference' in termMap ?
          algebraFactory.createTermExpression(references.getVariable(termMap.reference)) :
          SUBRULE(translateExpressionMap, termMap, references);
    }
  },
};
