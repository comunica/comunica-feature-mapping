import type { Algebra, AlgebraFactory } from '@comunica/utils-algebra';
import { Algebra as AlgebraTypes, algebraUtils } from '@comunica/utils-algebra';
import { getTermGenerator } from '@comunica/utils-mapping';
import { XSD_STRING } from '@traqula/algebra-rml-alpha';
import type { Algebra as TraqulaAlgebra } from '@traqula/algebra-transformations-1-2';

/**
 * Replace each term generator of an xsd:string literal of one variable by the string value of that variable, which
 * gives the same term: `to-literal(xsd:string, ?x)` is `STR(?x)`, the string value of a reference that a join key
 * compares.
 * @param operation An operation.
 * @param algebraFactory The factory to create the STR with.
 * @return The operation with those generators replaced.
 */
export function simplifyStringLiteralGeneratorsOfOneVariable<T extends Algebra.Operation>(
  operation: T,
  algebraFactory: AlgebraFactory,
): T {
  return <T> algebraUtils.mapOperationSub(operation, {}, {
    [AlgebraTypes.Types.EXPRESSION]: {
      [AlgebraTypes.ExpressionTypes.NAMED]: {
        transform(call) {
          const generator = getTermGenerator(<TraqulaAlgebra.Expression> call);
          if (generator?.kind !== 'literal' || generator.datatype !== XSD_STRING || generator.parts.length !== 1) {
            return call;
          }
          const [ part ] = generator.parts;
          return typeof part === 'string' ?
            call :
            algebraFactory.createOperatorExpression('str', [ algebraFactory.createTermExpression(part) ]);
        },
      },
    },
  });
}
