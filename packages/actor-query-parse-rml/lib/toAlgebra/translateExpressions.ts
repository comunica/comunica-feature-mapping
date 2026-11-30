import type { Algebra } from '@comunica/utils-algebra';
import { FUNCTION_INTERNAL_BLANK_NODE, FUNCTION_RML_TO_IRI } from '@comunica/utils-rml';
import { parseRmlTemplate } from '../RmlTemplate';
import { RmlVocabulary } from '../RmlVocabulary';
import type { RmlAlgebraIndir } from './core';
import type { RmlExpressionMap, RmlTermMap } from './model';
import type { RmlLogicalSourceReferences } from './RmlLogicalSourceReferences';

// Translating term maps into the expressions that generate their terms.

/**
 * Create the expression generating the term of a term map.
 * @param termMap The term map.
 * @param references The references of the logical source, to which the references of the term map are added.
 * @return An expression that errors if a referenced value is missing, so that no term is generated.
 * @throws Error if a template of the term map is invalid.
 * @example termMap, and the expression it gives
 * ```text
 * [ rml:template "http://ex.org/{id}" ]               → <internal://rml/to-iri>(baseIRI, "iri", "http://ex.org/", ?reference0)
 * [ rml:reference "age" ; rml:datatype xsd:integer ]  → STRDT(STR(?reference0), xsd:integer)
 * [ rml:reference "id" ; rml:termType rml:BlankNode ] → <internal://blank>(STR(?reference0))
 * ```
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

    switch (termMap.termType) {
      case RmlVocabulary.IRI:
      case RmlVocabulary.URI: {
        // The function encodes the referenced values of a template, which it gets as variables, so that they do not
        // change the structure of the IRI; the value of a reference is an IRI itself, which it inserts as is
        const encoding = 'reference' in termMap ? 'none' : (termMap.termType === RmlVocabulary.IRI ? 'iri' : 'uri');
        const parts = 'reference' in termMap ?
            [ references.getVariable(termMap.reference) ] :
          parseRmlTemplate(termMap.template)
            .map(part => 'text' in part ? dataFactory.literal(part.text) : references.getVariable(part.reference));

        return createNamedExpression(FUNCTION_RML_TO_IRI, [
          dataFactory.literal(termMap.baseIRI),
          dataFactory.literal(encoding),
          ...parts,
        ].map(term => algebraFactory.createTermExpression(term)));
      }

      case RmlVocabulary.UnsafeIRI:
        return algebraFactory.createOperatorExpression('iri', [ SUBRULE(translateExpressionMap, termMap, references) ]);

      case RmlVocabulary.BlankNode:
        return createNamedExpression(
          FUNCTION_INTERNAL_BLANK_NODE,
          [ SUBRULE(translateExpressionMap, termMap, references) ],
        );

      default: {
        // A term map has at most one of both
        const datatypeOrLanguage = termMap.datatype ?? termMap.language;
        if (datatypeOrLanguage) {
          return algebraFactory.createOperatorExpression(termMap.datatype ? 'strdt' : 'strlang', [
            SUBRULE(translateExpressionMap, termMap, references),
            SUBRULE(translateTermMap, datatypeOrLanguage, references),
          ]);
        }

        // A referenced value keeps the natural datatype of the data
        return 'reference' in termMap ?
          algebraFactory.createTermExpression(references.getVariable(termMap.reference)) :
          SUBRULE(translateExpressionMap, termMap, references);
      }
    }
  },
};

/**
 * Create the expression generating the string value of an expression map.
 * @param expressionMap The expression map.
 * @param references The references of the logical source, to which the references of the map are added.
 * @return An expression that errors if a referenced value is missing.
 * @throws Error if the template of the expression map is invalid.
 * @example expressionMap, and the expression it gives
 * ```text
 * [ rml:reference "name" ]               → STR(?reference0)
 * [ rml:template "{first} {last}" ]      → CONCAT(STR(?reference0), " ", STR(?reference1))
 * ```
 */
export const translateExpressionMap: RmlAlgebraIndir<
  'translateExpressionMap',
  Algebra.Expression,
  [RmlExpressionMap, RmlLogicalSourceReferences]
> = {
  name: 'translateExpressionMap',
  fun: () => ({ algebraFactory, dataFactory }, expressionMap, references) => {
    if ('constant' in expressionMap) {
      return algebraFactory.createTermExpression(expressionMap.constant);
    }

    const createReferenceExpression = (reference: string): Algebra.Expression => algebraFactory
      .createOperatorExpression('str', [ algebraFactory.createTermExpression(references.getVariable(reference)) ]);

    if ('reference' in expressionMap) {
      return createReferenceExpression(expressionMap.reference);
    }

    // A template concatenates its text with the values of its references
    const parts = parseRmlTemplate(expressionMap.template).map(part => 'text' in part ?
      algebraFactory.createTermExpression(dataFactory.literal(part.text)) :
      createReferenceExpression(part.reference));
    return parts.length === 1 ? parts[0] : algebraFactory.createOperatorExpression('concat', parts);
  },
};
