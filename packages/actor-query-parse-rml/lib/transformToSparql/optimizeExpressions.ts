import type { Algebra } from '@comunica/utils-algebra';
import { Algebra as AlgebraTypes, algebraUtils, isKnownSubType } from '@comunica/utils-algebra';
import type { IriValueEncoding } from '@comunica/utils-mapping';
import {
  FUNCTION_INTERNAL_BLANK_NODE,
  FUNCTION_MAPPING_IRI_SAFE,
  FUNCTION_MAPPING_TO_IRI,
  FUNCTION_MAPPING_TO_LANGSTR,
  FUNCTION_MAPPING_TO_LITERAL,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { RmlAlgebra } from '../rmlAlgebra';
import { XSD_STRING } from '../RmlVocabulary';
import type { IRmlLoweringContext } from './lowerRmlAlgebra';
import { getRmlAlgebraFunctionIri } from './lowerRmlAlgebra';

/**
 * The factories of the SPARQL algebra, and the blank node scope of a mapping.
 */
export interface IRmlOptimizeContext extends IRmlLoweringContext {
  /**
   * The scope within which toBNode gives the same blank node for the same value.
   */
  blankNodeScope: string;
}

/**
 * A rewrite of the SPARQL function of an RML algebra function, which takes its optimized arguments.
 */
type ExpressionRewrite = (args: Algebra.Expression[]) => Algebra.Expression;

/**
 * Rewrite the SPARQL functions of RML algebra functions into the SPARQL and mapping functions that engines implement.
 * @param operation The lowered RML algebra.
 * @param context The factories of the SPARQL algebra, and the blank node scope.
 * @return The operation with the rewritten expressions, and other functions as they are.
 */
export function optimizeExpressions<T extends Algebra.Operation>(operation: T, context: IRmlOptimizeContext): T {
  const rewrites = createExpressionRewrites(context);
  return <T> algebraUtils.mapOperationSub(operation, {}, {
    [AlgebraTypes.Types.EXPRESSION]: {
      [AlgebraTypes.ExpressionTypes.NAMED]: {
        transform: copy => rewrites[copy.name.value]?.(copy.args) ?? copy,
      },
    },
  });
}

/**
 * Create the rewrite of the SPARQL function of each RML algebra function.
 * @param context The factories of the SPARQL algebra, and the blank node scope.
 * @return The rewrites, by IRI of the SPARQL function of the RML algebra function.
 */
function createExpressionRewrites(context: IRmlOptimizeContext): Record<string, ExpressionRewrite> {
  const { dataFactory, algebraFactory, blankNodeScope } = context;
  const createTerm = (term: RDF.Term): Algebra.Expression => algebraFactory.createTermExpression(term);
  const createNamed = (name: string, args: Algebra.Expression[]): Algebra.Expression =>
    algebraFactory.createNamedExpression(dataFactory.namedNode(name), args);
  const createOperator = (operator: string, args: Algebra.Expression[]): Algebra.Expression =>
    algebraFactory.createOperatorExpression(operator, args);
  const xsdString = createTerm(dataFactory.namedNode(XSD_STRING));

  // A to-literal with datatype xsd:string concatenates its parts, which other mapping functions take as well
  const getStringParts = (expression: Algebra.Expression): Algebra.Expression[] =>
    (isKnownSubType(expression, AlgebraTypes.ExpressionTypes.NAMED) &&
      expression.name.value === FUNCTION_MAPPING_TO_LITERAL &&
      isKnownSubType(expression.args[0], AlgebraTypes.ExpressionTypes.TERM) &&
      expression.args[0].term.value === XSD_STRING ?
      expression.args.slice(1) :
        [ expression ]);

  // The variable that a part encodes for an IRI, with the encoding of the to-iri function
  const getEncodedVariable = (part: Algebra.Expression):
  { encoding: 'iri' | 'uri'; variable: Algebra.Expression } | undefined => {
    if (isKnownSubType(part, AlgebraTypes.ExpressionTypes.NAMED) && part.name.value === FUNCTION_MAPPING_IRI_SAFE) {
      return isVariableExpression(part.args[0]) ? { encoding: 'iri', variable: part.args[0] } : undefined;
    }
    // An ENCODE_FOR_URI in a lowering is the rewrite of uriSafe, of which the argument is a STR
    if (isKnownSubType(part, AlgebraTypes.ExpressionTypes.OPERATOR) && part.operator === 'encode_for_uri') {
      const [ stringValue ] = part.args;
      const isStringOfVariable = isKnownSubType(stringValue, AlgebraTypes.ExpressionTypes.OPERATOR) &&
        stringValue.operator === 'str' && isVariableExpression(stringValue.args[0]);
      return isStringOfVariable ? { encoding: 'uri', variable: stringValue.args[0] } : undefined;
    }
  };

  const createToIri = (base: Algebra.Expression, encoding: IriValueEncoding, parts: Algebra.Expression[]):
  Algebra.Expression =>
    createNamed(FUNCTION_MAPPING_TO_IRI, [ base, createTerm(dataFactory.literal(encoding)), ...parts ]);

  // The to-iri function encodes exactly its parts that are variables, with one encoding, or with none
  const rewriteToIri: ExpressionRewrite = ([ value, base ]) => {
    const parts = getStringParts(value);
    const encodedVariables = parts.map(getEncodedVariable);
    const encodings = new Set(encodedVariables.flatMap(encoded => encoded ? [ encoded.encoding ] : []));
    const isEncodable = encodings.size === 1 &&
      parts.every((part, index) => encodedVariables[index] ?? !isVariableExpression(part));
    return isEncodable ?
      createToIri(base, [ ...encodings ][0], parts.map((part, index) => encodedVariables[index]?.variable ?? part)) :
      createToIri(base, 'none', parts);
  };

  // The function S2B of a scope prefixes a value with the scope and its length, which keeps it injective and apart
  // from other scopes, and with a tag that keeps the blank nodes of values (v) apart from those of records (r)
  const blankNodePrefix = `${blankNodeScope.length}:${blankNodeScope}`;
  const createBlankNode = (parts: Algebra.Expression[]): Algebra.Expression =>
    createNamed(FUNCTION_INTERNAL_BLANK_NODE, [ createNamed(FUNCTION_MAPPING_TO_LITERAL, [ xsdString, ...parts ]) ]);

  const rewrites: Record<RmlAlgebra.Functions, ExpressionRewrite> = {
    [RmlAlgebra.Functions.CONCAT]: args =>
      createNamed(FUNCTION_MAPPING_TO_LITERAL, [ xsdString, ...args.flatMap(getStringParts) ]),
    [RmlAlgebra.Functions.IRI_SAFE]: args => createNamed(FUNCTION_MAPPING_IRI_SAFE, args),
    [RmlAlgebra.Functions.URI_SAFE]: ([ value ]) =>
      createOperator('encode_for_uri', [ createOperator('str', [ value ]) ]),
    [RmlAlgebra.Functions.TO_IRI]: rewriteToIri,
    [RmlAlgebra.Functions.TO_UNSAFE_IRI]: ([ value, base ]) => createToIri(base, 'unsafe', getStringParts(value)),
    [RmlAlgebra.Functions.TO_BNODE]: ([ value ]) =>
      createBlankNode([ createTerm(dataFactory.literal(`${blankNodePrefix}v`)), ...getStringParts(value) ]),
    // The position of a record has only digits, so a space separates it from the identity of the term map
    [RmlAlgebra.Functions.TO_RECORD_BNODE]: ([ termMap, position ]) => createBlankNode([
      createTerm(dataFactory.literal(`${blankNodePrefix}r`)),
      position,
      createTerm(dataFactory.literal(' ')),
      termMap,
    ]),
    [RmlAlgebra.Functions.TO_LITERAL]: ([ value, datatype ]) =>
      createNamed(FUNCTION_MAPPING_TO_LITERAL, [ datatype, ...getStringParts(value) ]),
    [RmlAlgebra.Functions.TO_LANG_LITERAL]: ([ value, language ]) =>
      createNamed(FUNCTION_MAPPING_TO_LANGSTR, [ language, ...getStringParts(value) ]),
  };
  return Object.fromEntries(Object.entries(rewrites)
    .map(([ name, rewrite ]) => [ getRmlAlgebraFunctionIri(name), rewrite ]));
}

/**
 * Check if an expression is a variable.
 * @param expression The expression.
 * @return If it is a term expression of a variable.
 */
function isVariableExpression(expression: Algebra.Expression): boolean {
  return isKnownSubType(expression, AlgebraTypes.ExpressionTypes.TERM) && expression.term.termType === 'Variable';
}
