import type * as RDF from '@rdfjs/types';
import type { Algebra } from '@traqula/algebra-transformations-1-2';
import { AlgebraFactory } from '@traqula/algebra-transformations-1-2';
import { DF } from '../lib';

const AF = new AlgebraFactory(DF);

/**
 * An argument of a mapping function: a string is a literal, a term or expression is itself.
 */
export type MappingArgument = string | RDF.Term | Algebra.Expression;

/**
 * Create a call of a mapping function.
 * @param name The name of the function.
 * @param args Its arguments.
 * @return The call.
 */
export function mappingCall(name: string, ...args: MappingArgument[]): Algebra.Expression {
  return AF.createNamedExpression(DF.namedNode(name), args.map((argument) => {
    if (typeof argument === 'string') {
      return AF.createTermExpression(DF.literal(argument));
    }
    return 'termType' in argument ? AF.createTermExpression(argument) : argument;
  }));
}
