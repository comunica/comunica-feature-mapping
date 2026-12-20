import type { Algebra, AlgebraFactory } from '@comunica/utils-algebra';
import { Algebra as AlgebraTypes, algebraUtils } from '@comunica/utils-algebra';
import { createPartTextExpression, getTermGenerator } from '@comunica/utils-mapping';
import { XSD_STRING } from '@traqula/algebra-rml-alpha';
import type { Algebra as TraqulaAlgebra } from '@traqula/algebra-transformations-1-2';

/**
 * Replace each `to-literal` of xsd:string of one varying part, a variable or an opaque part, by the STR of that part,
 * as a `to-literal` of xsd:string is STR: `to-literal(xsd:string, ?x)` is `STR(?x)`. One of more parts stays a term
 * generator, whose parts `equatePartsOfJoinKeys` reads.
 * @param operation An operation.
 * @param algebraFactory The factory to create the STR with.
 * @return The operation with those generators replaced.
 */
export function simplifyStringLiteralGeneratorsOfOneVaryingPart<T extends Algebra.Operation>(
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
          return typeof part === 'string' ? call : createPartTextExpression(generator, part, algebraFactory)!;
        },
      },
    },
  });
}
