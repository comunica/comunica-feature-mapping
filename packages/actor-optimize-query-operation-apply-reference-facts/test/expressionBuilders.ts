import type { IMappingReferenceFacts } from '@comunica/bus-resolve-mapping-source';
import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import type { MappingSource } from '@comunica/utils-mapping';
import { datatypeString, FUNCTION_MAPPING_TO_LITERAL, MappingAlgebraFactory } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { DataFactory } from 'rdf-data-factory';
import type { MappingArgument } from '../../utils-mapping/test/mappingCall';
import { mappingCall } from '../../utils-mapping/test/mappingCall';

export const DF = new DataFactory();
export const AF = new AlgebraFactory(DF);
export const MAF = new MappingAlgebraFactory(DF);

/**
 * Create the expression of a variable or a term.
 * @param term The variable or term.
 * @return The expression.
 */
export function termOf(term: RDF.Term): Algebra.Expression {
  return AF.createTermExpression(term);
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
 * Create a call of to-literal of xsd:string.
 * @param parts The parts of the value: fixed text, variables or expressions.
 * @return The call.
 */
export function stringLiteralOf(...parts: MappingArgument[]): Algebra.Expression {
  return <Algebra.Expression> mappingCall(FUNCTION_MAPPING_TO_LITERAL, datatypeString, ...parts);
}

/**
 * Create a SOURCE operation whose references carry the same facts.
 * @param referenceFormulation The reference formulation of its logical source.
 * @param references The references.
 * @param facts What the reference formulation declares about each reference.
 * @return The SOURCE operation.
 */
export function mappingSourceOf(
  referenceFormulation: string,
  references: { variable: RDF.Variable; reference: string }[],
  facts: IMappingReferenceFacts,
): MappingSource {
  const logicalSource = { sourceUrl: 'people.csv', referenceFormulation };
  const mappingSource = <MappingSource> MAF.createMappingSource(logicalSource, references);
  const referenceFacts = Object.fromEntries(references.map(({ reference }) => [ reference, facts ]));
  return { ...mappingSource, metadata: { ...mappingSource.metadata, referenceFacts }};
}
