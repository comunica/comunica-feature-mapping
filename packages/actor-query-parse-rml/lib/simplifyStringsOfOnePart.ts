import type { Algebra, AlgebraFactory } from '@comunica/utils-algebra';
import { Algebra as AlgebraTypes, algebraUtils } from '@comunica/utils-algebra';
import { createPartTextExpression, getTermGenerator } from '@comunica/utils-mapping';
import { XSD_STRING } from '@traqula/algebra-rml-alpha';
import type { Algebra as TraqulaAlgebra } from '@traqula/algebra-transformations-1-2';

/**
 * Replace each term generator of an xsd:string of one part by the string value of that part:
 * `to-literal(xsd:string, ?x)` is `STR(?x)`. Both give the string value of the part as an xsd:string, which is always
 * well-typed, and both fail on a part without string value. A generator of several parts has no such expression, as a
 * CONCAT of their STRs is no simpler.
 *
 * This says in SPARQL what a join key of a mapping compares: the string value of a reference.
 *
 * @param operation An operation.
 * @param algebraFactory The factory to create the STR with.
 * @return The operation with those generators replaced.
 */
export function simplifyStringsOfOnePart<T extends Algebra.Operation>(operation: T, algebraFactory: AlgebraFactory): T {
  return <T> algebraUtils.mapOperationSub(operation, {}, {
    [AlgebraTypes.Types.EXPRESSION]: {
      [AlgebraTypes.ExpressionTypes.NAMED]: {
        transform(call) {
          const generator = getTermGenerator(<TraqulaAlgebra.Expression> call);
          const isString = generator?.kind === 'literal' && generator.datatype === XSD_STRING;
          const [ part, ...otherParts ] = isString ? generator.parts : [];
          return part === undefined || typeof part === 'string' || otherParts.length > 0 ?
            call :
            createPartTextExpression(generator!, part, algebraFactory)!;
        },
      },
    },
  });
}
