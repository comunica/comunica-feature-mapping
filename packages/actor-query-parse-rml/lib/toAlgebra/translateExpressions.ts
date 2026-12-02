import type { Algebra } from '@comunica/utils-algebra';
import type { MappingSourceReference } from '@comunica/utils-mapping';
import {
  FUNCTION_INTERNAL_BLANK_NODE,
  FUNCTION_MAPPING_TO_IRI,
  FUNCTION_MAPPING_TO_LANGSTR,
  FUNCTION_MAPPING_TO_LITERAL,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { RmlVocabulary, XSD_STRING } from '../RmlVocabulary';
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
  references: MappingSourceReference[];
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
 * [ rml:template "http://ex.org/{id}" ]               → <internal://mapping/to-iri>(baseIRI, "iri", "http://ex.org/", ?reference0)
 * [ rml:reference "age" ; rml:datatype xsd:integer ]  → <internal://mapping/to-literal>(xsd:integer, ?reference0)
 * [ rml:template "{a} {b}" ; rml:language "en" ]      → <internal://mapping/to-langstr>("en", ?reference0, " ", ?reference1)
 * [ rml:reference "id" ; rml:termType rml:BlankNode ] → <internal://blank>(<internal://mapping/to-literal>(xsd:string, ?reference0))
 * ```
 */
export const translateTermMap:
RmlTranslateIndir<'translateTermMap', Algebra.Expression, [RmlTermMap, RmlLogicalSourceReferences]> = {
  name: 'translateTermMap',
  fun: ({ SUBRULE }) => ({ algebraFactory, dataFactory, blankNodeScope }, termMap, references) => {
    if (isConstantMap(termMap)) {
      return algebraFactory.createTermExpression(termMap.constant);
    }

    const createNamedExpression = (functionName: string, args: Algebra.Expression[]): Algebra.Expression =>
      algebraFactory.createNamedExpression(dataFactory.namedNode(functionName), args);

    const getVariable = (reference: string): RDF.Variable =>
      SUBRULE(translateReferenceVariable, references, reference);

    // The parts of the value, as arguments of the RML functions: the fixed text of a template is a literal,
    // and a referenced value the variable of its reference
    const getParts = (): Algebra.Expression[] => (isReferenceMap(termMap) ?
        [ getVariable(termMap.reference) ] :
      termMap.template.map(part => isTemplateText(part) ? dataFactory.literal(part.text) : getVariable(part.reference)))
      .map(term => algebraFactory.createTermExpression(term));

    switch (termMap.termType) {
      case RmlVocabulary.IRI:
      case RmlVocabulary.URI: {
        // The function encodes the referenced values of a template, which it gets as variables, so that they do not
        // change the structure of the IRI; the value of a reference is an IRI itself, which it inserts as is
        const encoding = isReferenceMap(termMap) ? 'none' : (termMap.termType === RmlVocabulary.IRI ? 'iri' : 'uri');
        return createNamedExpression(FUNCTION_MAPPING_TO_IRI, [
          algebraFactory.createTermExpression(dataFactory.literal(termMap.baseIRI)),
          algebraFactory.createTermExpression(dataFactory.literal(encoding)),
          ...getParts(),
        ]);
      }

      case RmlVocabulary.UnsafeIRI:
        return algebraFactory.createOperatorExpression('iri', [ SUBRULE(translateExpressionMap, termMap, references) ]);

      case RmlVocabulary.BlankNode:
        // RML identifies a blank node by the string its map generates, so the template is one string argument.
        // A scope comes first with its length, so that no value of another scope gives the same string.
        return createNamedExpression(FUNCTION_INTERNAL_BLANK_NODE, [
          createNamedExpression(FUNCTION_MAPPING_TO_LITERAL, [
            algebraFactory.createTermExpression(dataFactory.namedNode(XSD_STRING)),
            ...blankNodeScope === undefined ?
                [] :
                [ algebraFactory.createTermExpression(dataFactory.literal(`${blankNodeScope.length}:${blankNodeScope}`)) ],
            ...getParts(),
          ]),
        ]);

      case RmlVocabulary.Literal: {
        const { literalMap } = termMap;
        // A datatype is an IRI, while a language tag is the string value of its map
        if (literalMap) {
          return literalMap.position === 'datatype' ?
            createNamedExpression(FUNCTION_MAPPING_TO_LITERAL, [
              SUBRULE(translateTermMap, literalMap.termMap, references),
              ...getParts(),
            ]) :
            createNamedExpression(FUNCTION_MAPPING_TO_LANGSTR, [
              SUBRULE(translateExpressionMap, literalMap.termMap, references),
              ...getParts(),
            ]);
        }

        // A referenced value keeps the natural datatype of the data
        return isReferenceMap(termMap) ?
          algebraFactory.createTermExpression(getVariable(termMap.reference)) :
          createNamedExpression(FUNCTION_MAPPING_TO_LITERAL, [
            algebraFactory.createTermExpression(dataFactory.namedNode(XSD_STRING)),
            ...getParts(),
          ]);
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
