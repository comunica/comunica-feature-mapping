import type { Algebra } from '@comunica/utils-algebra';
import { Algebra as AlgebraTypes, isKnownSubType, transformer } from '@comunica/utils-algebra';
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
import { RML_ALGEBRA_FUNCTION_PREFIX } from './lowerRmlAlgebra';

/**
 * A rewrite of the SPARQL function of an RML algebra function, which takes its optimized arguments.
 */
type ExpressionRewrite = (args: Algebra.Expression[]) => Algebra.Expression;

/**
 * Rewrite the SPARQL functions of the RML algebra functions into SPARQL functions and dedicated extension functions.
 * Each rewrite holds by the definition of the functions it gives, and leaves the functions without one as they are.
 * @param operation The lowered RML algebra.
 * @param context The factories of the SPARQL algebra.
 * @return The operation with the rewritten expressions.
 */
export function optimizeExpressions(operation: Algebra.Operation, context: IRmlLoweringContext): Algebra.Operation {
  const rewrites = createExpressionRewrites(context);
  return transformer.transformNodeSpecific<'unsafe', Algebra.Operation>(operation, {}, {
    [AlgebraTypes.Types.EXPRESSION]: {
      [AlgebraTypes.ExpressionTypes.NAMED]: {
        transform: copy => rewrites[copy.name.value]?.(copy.args) ?? copy,
      },
    },
  });
}

/**
 * Create the rewrite of the SPARQL function of each RML algebra function.
 * @param context The factories of the SPARQL algebra.
 * @return The rewrites, by IRI of the SPARQL function of the RML algebra function.
 */
function createExpressionRewrites(context: IRmlLoweringContext): Record<string, ExpressionRewrite> {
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
  const getEncodedVariable = (part: Algebra.Expression): [string, Algebra.Expression] | undefined => {
    if (isKnownSubType(part, AlgebraTypes.ExpressionTypes.NAMED) && part.name.value === FUNCTION_MAPPING_IRI_SAFE) {
      return isVariableExpression(part.args[0]) ? [ 'iri', part.args[0] ] : undefined;
    }
    // An ENCODE_FOR_URI in a lowering is the rewrite of uriSafe, of which the argument is a STR
    if (isKnownSubType(part, AlgebraTypes.ExpressionTypes.OPERATOR) && part.operator === 'encode_for_uri') {
      const [ value ] = (<Algebra.OperatorExpression> part.args[0]).args;
      return isVariableExpression(value) ? [ 'uri', value ] : undefined;
    }
  };

  // The to-iri function encodes exactly its parts that are variables, with one encoding, or with none
  const rewriteToIri: ExpressionRewrite = ([ value, base ]) => {
    const parts = getStringParts(value);
    const encodedVariables = parts.map(getEncodedVariable);
    const encodings = new Set(encodedVariables.flatMap(encoded => encoded ? [ encoded[0] ] : []));
    const isEncodable = encodings.size === 1 &&
      parts.every((part, index) => encodedVariables[index] ?? !isVariableExpression(part));
    if (!isEncodable) {
      return createNamed(FUNCTION_MAPPING_TO_IRI, [ base, createTerm(dataFactory.literal('none')), ...parts ]);
    }
    const [ encoding ] = encodings;
    return createNamed(FUNCTION_MAPPING_TO_IRI, [
      base,
      createTerm(dataFactory.literal(encoding)),
      ...parts.map((part, index) => encodedVariables[index]?.[1] ?? part),
    ]);
  };

  const rewrites: Record<RmlAlgebra.Functions, ExpressionRewrite> = {
    [RmlAlgebra.Functions.CONCAT]: args =>
      createNamed(FUNCTION_MAPPING_TO_LITERAL, [ xsdString, ...args.flatMap(getStringParts) ]),
    [RmlAlgebra.Functions.IRI_SAFE]: args => createNamed(FUNCTION_MAPPING_IRI_SAFE, args),
    [RmlAlgebra.Functions.URI_SAFE]: ([ value ]) =>
      createOperator('encode_for_uri', [ createOperator('str', [ value ]) ]),
    [RmlAlgebra.Functions.TO_IRI]: rewriteToIri,
    // IRI resolves against the base IRI of the query instead of the given one (#12)
    [RmlAlgebra.Functions.TO_UNSAFE_IRI]: ([ value ]) => createOperator('iri', [ createOperator('str', [ value ]) ]),
    // The function S2B of the scope prefixes the value with the scope and its length, so that it stays injective,
    // and no value of another scope gives the same blank node
    [RmlAlgebra.Functions.TO_BNODE]: ([ value ]) => createNamed(FUNCTION_INTERNAL_BLANK_NODE, [
      createNamed(FUNCTION_MAPPING_TO_LITERAL, [
        xsdString,
        createTerm(dataFactory.literal(`${blankNodeScope.length}:${blankNodeScope}`)),
        ...getStringParts(value),
      ]),
    ]),
    [RmlAlgebra.Functions.TO_LITERAL]: ([ value, datatype ]) =>
      createNamed(FUNCTION_MAPPING_TO_LITERAL, [ datatype, ...getStringParts(value) ]),
    [RmlAlgebra.Functions.TO_LANG_LITERAL]: ([ value, language ]) =>
      createNamed(FUNCTION_MAPPING_TO_LANGSTR, [ language, ...getStringParts(value) ]),
  };
  return Object.fromEntries(Object.entries(rewrites)
    .map(([ name, rewrite ]) => [ `${RML_ALGEBRA_FUNCTION_PREFIX}${name}`, rewrite ]));
}

/**
 * Check if an expression is a variable.
 * @param expression The expression.
 * @return If it is a term expression of a variable.
 */
function isVariableExpression(expression: Algebra.Expression): boolean {
  return isKnownSubType(expression, AlgebraTypes.ExpressionTypes.TERM) && expression.term.termType === 'Variable';
}
