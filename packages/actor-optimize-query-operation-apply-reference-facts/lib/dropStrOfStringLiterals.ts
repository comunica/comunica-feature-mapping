import type { Algebra } from '@comunica/utils-algebra';
import { Algebra as AlgebraTypes, algebraUtils } from '@comunica/utils-algebra';
import type { KnownBinding } from '@comunica/utils-mapping';
import {
  datatypeString,
  DF,
  getKnownBindings,
  isVariableExpression,
  leaveExistencePatterns,
} from '@comunica/utils-mapping';
import type { Algebra as TraqulaAlgebra } from '@traqula/algebra-transformations-1-2';

/**
 * The kind of term of an xsd:string literal, as {@link KnownBinding} gives it.
 */
const STRING_LITERAL_KIND = DF.literal('', datatypeString);

/**
 * Replace the STR of a variable that a BIND or FILTER reads where it is known to be an xsd:string literal by that
 * variable, as the string value of such a literal is the literal itself: `sameTerm(?x, STR(?x))` holds, and where ?x
 * is unbound, both are.
 * @param operation An operation, whose SOURCE operations carry the facts of their references.
 * @return The operation without those STR calls.
 */
export function dropStrOfStringLiterals<T extends Algebra.Operation>(operation: T): T {
  const withoutStrOf = (expression: Algebra.Expression, input: Algebra.Operation): Algebra.Expression => {
    // What the input binds is only needed for a STR, so it is only read then
    let knownBindings: Map<string, KnownBinding> | undefined;
    return <Algebra.Expression> algebraUtils.mapOperationSub(expression, {}, {
      [AlgebraTypes.Types.EXPRESSION]: {
        [AlgebraTypes.ExpressionTypes.OPERATOR]: {
          transform(call) {
            // Comunica types its expressions more loosely than the SPARQL algebra
            const argument = <TraqulaAlgebra.Expression> call.args[0];
            if (call.operator !== 'str' || !isVariableExpression(argument)) {
              return call;
            }
            knownBindings ??= getKnownBindings(input);
            const knownBinding = knownBindings.get(argument.term.value);
            return knownBinding && 'termKind' in knownBinding && knownBinding.termKind.equals(STRING_LITERAL_KIND) ?
              <Algebra.Expression> argument :
              call;
          },
        },
        // The pattern of an EXISTS binds its variables otherwise, and its BINDs and FILTERs read their own inputs
        [AlgebraTypes.ExpressionTypes.EXISTENCE]: leaveExistencePatterns,
      },
    });
  };
  return <T> algebraUtils.mapOperation(operation, {
    [AlgebraTypes.Types.EXTEND]: {
      transform: extend => ({ ...extend, expression: withoutStrOf(extend.expression, extend.input) }),
    },
    [AlgebraTypes.Types.FILTER]: {
      transform: filter => ({ ...filter, expression: withoutStrOf(filter.expression, filter.input) }),
    },
  });
}
