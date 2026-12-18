import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { FUNCTION_MAPPING_TO_LITERAL } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { DataFactory } from 'rdf-data-factory';

export const DF = new DataFactory();
export const AF = new AlgebraFactory(DF);

/**
 * Create the expression of a variable or a term.
 * @param term The variable or term.
 * @return The expression.
 */
export function termOf(term: RDF.Term): Algebra.Expression {
  return AF.createTermExpression(term);
}

/**
 * Create the expression of a plain literal, such as the fixed text of a template.
 * @param value The text.
 * @return The expression.
 */
export function text(value: string): Algebra.Expression {
  return termOf(DF.literal(value));
}

/**
 * Create the STR of an expression.
 * @param expression The expression.
 * @return The STR.
 */
export function str(expression: Algebra.Expression): Algebra.Expression {
  return AF.createOperatorExpression('str', [ expression ]);
}

/**
 * Create a call of to-literal.
 * @param datatype The datatype IRI.
 * @param parts The parts of the value.
 * @return The call.
 */
export function literalOf(datatype: string, ...parts: Algebra.Expression[]): Algebra.Expression {
  const datatypeIri = termOf(DF.namedNode(datatype));
  return AF.createNamedExpression(DF.namedNode(FUNCTION_MAPPING_TO_LITERAL), [ datatypeIri, ...parts ]);
}
