import type { Algebra, AlgebraFactory } from '@comunica/utils-algebra';
import { Algebra as AlgebraTypes, algebraUtils } from '@comunica/utils-algebra';
import { datatypeString, getTermGenerator } from '@comunica/utils-mapping';
import type { Algebra as TraqulaAlgebra } from '@traqula/algebra-transformations-1-2';

/**
 * Replace each `to-literal(xsd:string, ?x)` by `STR(?x)`, as a `to-literal` of xsd:string is STR, for
 * `dropStrOfStringLiterals` to drop where ?x is an xsd:string literal.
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
          if (generator?.kind !== 'literal' || generator.datatype !== datatypeString.value ||
            generator.parts.length !== 1) {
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
