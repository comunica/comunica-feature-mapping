import type { Algebra } from '@comunica/utils-algebra';
import type { RmlLogicalSourceReference } from '@comunica/utils-rml';
import { FUNCTION_INTERNAL_BLANK_NODE, FUNCTION_RML_TO_IRI } from '@comunica/utils-rml';
import type * as RDF from '@rdfjs/types';
import { RmlVocabulary } from '../RmlVocabulary';
import type { RmlTranslateIndir } from './core';
import type { RmlExpressionMap, RmlTermMap } from './model';
import { isConstantMap, isReferenceMap, isTemplateText } from './modelUtils';

// Translating term maps into the expressions that generate their terms.

/**
 * The references to read from a logical source, which the translation of its term maps collects.
 */
export type RmlLogicalSourceReferences = {
  /**
   * The prefix of the variable names, which differs between the sources of a join.
   */
  variablePrefix: string;
  /**
   * The references to read, each with the variable its values are bound to.
   */
  references: RmlLogicalSourceReference[];
};

/**
 * Get the variable that the values of a reference are bound to, adding the reference on first use.
 * @param references The references of the logical source.
 * @param reference The reference to read.
 * @return The variable of the reference, which stays unbound for records without a value.
 * @example with variable prefix "reference"
 * ```text
 * "name" → ?reference0
 * "age"  → ?reference1
 * "name" → ?reference0, as the reference is already read
 * ```
 */
export const translateReferenceVariable: RmlTranslateIndir<
  'translateReferenceVariable',
  RDF.Variable,
  [RmlLogicalSourceReferences, string]
> = {
  name: 'translateReferenceVariable',
  fun: () => ({ dataFactory }, { variablePrefix, references }, reference) => {
    let variable = references.find(entry => entry.reference === reference)?.variable;
    if (!variable) {
      variable = dataFactory.variable(`${variablePrefix}${references.length}`);
      references.push({ variable, reference });
    }
    return variable;
  },
};

/**
 * Create the expression generating the term of a term map.
 * @param termMap The term map.
 * @param references The references of the logical source, to which the references of the term map are added.
 * @return An expression that errors if a referenced value is missing, so that no term is generated.
 * @example termMap, and the expression it gives
 * ```text
 * [ rml:template "http://ex.org/{id}" ]               → <internal://rml/to-iri>(baseIRI, "iri", "http://ex.org/", ?reference0)
 * [ rml:reference "age" ; rml:datatype xsd:integer ]  → STRDT(STR(?reference0), xsd:integer)
 * [ rml:reference "id" ; rml:termType rml:BlankNode ] → <internal://blank>(STR(?reference0))
 * ```
 */
export const translateTermMap:
RmlTranslateIndir<'translateTermMap', Algebra.Expression, [RmlTermMap, RmlLogicalSourceReferences]> = {
  name: 'translateTermMap',
  fun: ({ SUBRULE }) => ({ algebraFactory, dataFactory }, termMap, references) => {
    if (isConstantMap(termMap)) {
      return algebraFactory.createTermExpression(termMap.constant);
    }

    const createNamedExpression = (functionName: string, args: Algebra.Expression[]): Algebra.Expression =>
      algebraFactory.createNamedExpression(dataFactory.namedNode(functionName), args);

    const getVariable = (reference: string): RDF.Variable =>
      SUBRULE(translateReferenceVariable, references, reference);

    switch (termMap.termType) {
      case RmlVocabulary.IRI:
      case RmlVocabulary.URI: {
        // The function encodes the referenced values of a template, which it gets as variables, so that they do not
        // change the structure of the IRI; the value of a reference is an IRI itself, which it inserts as is
        const encoding = isReferenceMap(termMap) ? 'none' : (termMap.termType === RmlVocabulary.IRI ? 'iri' : 'uri');
        const parts = isReferenceMap(termMap) ?
            [ getVariable(termMap.reference) ] :
          termMap.template.map(part =>
            isTemplateText(part) ? dataFactory.literal(part.text) : getVariable(part.reference));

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

      case RmlVocabulary.Literal: {
        const { literalMap } = termMap;
        // A datatype is an IRI, while a language tag is the string value of its map,
        // as a referenced value would otherwise keep a natural datatype that STRLANG does not accept
        if (literalMap) {
          return literalMap.position === 'datatype' ?
            algebraFactory.createOperatorExpression('strdt', [
              SUBRULE(translateExpressionMap, termMap, references),
              SUBRULE(translateTermMap, literalMap.termMap, references),
            ]) :
            algebraFactory.createOperatorExpression('strlang', [
              SUBRULE(translateExpressionMap, termMap, references),
              SUBRULE(translateExpressionMap, literalMap.termMap, references),
            ]);
        }

        // A referenced value keeps the natural datatype of the data
        return isReferenceMap(termMap) ?
          algebraFactory.createTermExpression(getVariable(termMap.reference)) :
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
 * @example expressionMap, and the expression it gives
 * ```text
 * [ rml:reference "name" ]               → STR(?reference0)
 * [ rml:template "{first} {last}" ]      → CONCAT(STR(?reference0), " ", STR(?reference1))
 * ```
 */
export const translateExpressionMap: RmlTranslateIndir<
  'translateExpressionMap',
  Algebra.Expression,
  [RmlExpressionMap, RmlLogicalSourceReferences]
> = {
  name: 'translateExpressionMap',
  fun: ({ SUBRULE }) => ({ algebraFactory, dataFactory }, expressionMap, references) => {
    if (isConstantMap(expressionMap)) {
      return algebraFactory.createTermExpression(expressionMap.constant);
    }

    const createReferenceExpression = (reference: string): Algebra.Expression => algebraFactory
      .createOperatorExpression('str', [
        algebraFactory.createTermExpression(SUBRULE(translateReferenceVariable, references, reference)),
      ]);

    if (isReferenceMap(expressionMap)) {
      return createReferenceExpression(expressionMap.reference);
    }

    // A template concatenates its text with the values of its references
    const parts = expressionMap.template.map(part => isTemplateText(part) ?
      algebraFactory.createTermExpression(dataFactory.literal(part.text)) :
      createReferenceExpression(part.reference));
    return parts.length === 1 ? parts[0] : algebraFactory.createOperatorExpression('concat', parts);
  },
};
