import type { Algebra, AlgebraFactory } from '@comunica/utils-algebra';
import { Algebra as AlgebraTypes, algebraUtils } from '@comunica/utils-algebra';
import type { KnownBinding } from '@comunica/utils-mapping';
import {
  getKnownBindings,
  getStringValuePart,
  getTermGenerator,
  isKnownStringLiteral,
  isOpaqueValuePart,
  isVariableExpression,
  leaveExistencePatterns,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import type { Algebra as TraqulaAlgebra } from '@traqula/algebra-transformations-1-2';

/**
 * Simplify the string values that the BINDs and FILTERs of an operation read, in one traversal: a `to-literal` of
 * xsd:string is STR, and the STR of an xsd:string literal is that literal.
 * @param operation An operation, whose SOURCE operations carry the facts of their references.
 * @param algebraFactory The factory to create the STR calls with.
 * @return The operation with a `to-literal` of xsd:string of one varying part, a variable or an opaque part such as
 *   `UCASE(?x)`, replaced by the STR of that part, and `STR(?x)` by `?x` where the input of the BIND or FILTER is known
 *   to bind ?x to an xsd:string literal.
 */
export function simplifyStringValues<T extends Algebra.Operation>(operation: T, algebraFactory: AlgebraFactory): T {
  return <T> algebraUtils.mapOperation(operation, {
    [AlgebraTypes.Types.EXTEND]: {
      transform: extend => ({
        ...extend,
        expression: simplifyStringValuesIn(extend.expression, extend.input, algebraFactory),
      }),
    },
    [AlgebraTypes.Types.FILTER]: {
      transform: filter => ({
        ...filter,
        expression: simplifyStringValuesIn(filter.expression, filter.input, algebraFactory),
      }),
    },
  });
}

/**
 * Simplify the string values that an expression reads over the solutions of an input.
 * @param expression The expression.
 * @param input The input that binds the variables it reads.
 * @param algebraFactory The factory to create the STR calls with.
 * @return The expression with its string values simplified.
 */
function simplifyStringValuesIn(
  expression: Algebra.Expression,
  input: Algebra.Operation,
  algebraFactory: AlgebraFactory,
): Algebra.Expression {
  // What the input binds is only needed for a string value of a variable, so it is only read then
  let knownBindings: Map<string, KnownBinding> | undefined;
  // The string value of an xsd:string literal is the literal itself: `sameTerm(?x, STR(?x))`, also where ?x is unbound
  const stringValueOf = (variable: RDF.Variable): Algebra.Expression => {
    knownBindings ??= getKnownBindings(input);
    const variableExpression = algebraFactory.createTermExpression(variable);
    return isKnownStringLiteral(knownBindings.get(variable.value)) ?
      variableExpression :
      algebraFactory.createOperatorExpression('str', [ variableExpression ]);
  };
  return <Algebra.Expression> algebraUtils.mapOperationSub(expression, {}, {
    [AlgebraTypes.Types.EXPRESSION]: {
      // A to-literal of xsd:string of one varying part gives the string value of that part
      [AlgebraTypes.ExpressionTypes.NAMED]: {
        transform(call) {
          const generator = getTermGenerator(<TraqulaAlgebra.Expression> call);
          const part = generator && getStringValuePart(generator);
          if (!part) {
            return call;
          }
          return isOpaqueValuePart(part) ?
            algebraFactory.createOperatorExpression('str', [ part.expression ]) :
            stringValueOf(part);
        },
      },
      [AlgebraTypes.ExpressionTypes.OPERATOR]: {
        transform(call) {
          // Comunica types its expressions more loosely than the SPARQL algebra
          const argument = <TraqulaAlgebra.Expression> call.args[0];
          return call.operator === 'str' && isVariableExpression(argument) ?
            stringValueOf(argument.term) :
            call;
        },
      },
      // The pattern of an EXISTS binds its variables otherwise, and its BINDs and FILTERs read their own inputs
      [AlgebraTypes.ExpressionTypes.EXISTENCE]: leaveExistencePatterns,
    },
  });
}
