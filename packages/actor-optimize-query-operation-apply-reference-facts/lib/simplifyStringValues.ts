import type { KnownBinding, TransformationContext } from '@comunica/utils-mapping';
import {
  getKnownBindings,
  getStringValuePart,
  getTermGenerator,
  isKnownStringLiteral,
  isOpaqueValuePart,
  isVariableExpression,
  leaveExistencePatterns,
  rewriteInExistenceScopes,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';

/**
 * Simplify the string values that the BINDs and FILTERs of an operation read, in one traversal: a `to-literal` of
 * xsd:string is STR, and the STR of an xsd:string literal is that literal.
 * @param c The context, to create the STR calls with.
 * @param operation An operation, whose SOURCE operations carry the facts of their references.
 * @return The operation with a `to-literal` of xsd:string of one varying part, a variable or an opaque part such as
 *   `UCASE(?x)`, replaced by the STR of that part, and `STR(?x)` by `?x` where the input of the BIND or FILTER is known
 *   to bind ?x to an xsd:string literal.
 */
export function simplifyStringValues<T extends Algebra.Operation>(c: TransformationContext, operation: T): T {
  return rewriteInExistenceScopes(c, operation, (scopeContext, scopedOperation) =>
    c.astTransformer.transformNodeSpecific<'unsafe', Algebra.Operation>(scopedOperation, {
      [Algebra.Types.EXTEND]: {
        transform: extend => ({
          ...extend,
          expression: simplifyStringValuesIn(scopeContext, extend.expression, extend.input),
        }),
      },
      [Algebra.Types.FILTER]: {
        transform: filter => ({
          ...filter,
          expression: simplifyStringValuesIn(scopeContext, filter.expression, filter.input),
        }),
      },
    }, { [Algebra.Types.EXPRESSION]: { [Algebra.ExpressionTypes.EXISTENCE]: leaveExistencePatterns }}));
}

/**
 * Simplify the string values that an expression reads over the solutions of an input.
 * @param c The context, in the scope of the EXISTS around the input, if any.
 * @param expression The expression.
 * @param input The input that binds the variables it reads.
 * @return The expression with its string values simplified.
 */
function simplifyStringValuesIn(
  c: TransformationContext,
  expression: Algebra.Expression,
  input: Algebra.Operation,
): Algebra.Expression {
  // What the input binds is only needed for a string value of a variable, so it is only read then
  let knownBindings: Map<string, KnownBinding> | undefined;
  // The string value of an xsd:string literal is the literal itself: `sameTerm(?x, STR(?x))`, also where ?x is unbound
  const stringValueOf = (variable: RDF.Variable): Algebra.Expression => {
    knownBindings ??= getKnownBindings(input, c.existenceScope);
    const variableExpression = c.AF.createTermExpression(variable);
    return isKnownStringLiteral(knownBindings.get(variable.value)) ?
      variableExpression :
      c.AF.createOperatorExpression('str', [ variableExpression ]);
  };
  return c.astTransformer.transformNodeSpecific<'unsafe', Algebra.Expression>(expression, {}, {
    [Algebra.Types.EXPRESSION]: {
      // A to-literal of xsd:string of one varying part gives the string value of that part
      [Algebra.ExpressionTypes.NAMED]: {
        transform(call) {
          const generator = getTermGenerator(call);
          const part = generator && getStringValuePart(generator);
          if (!part) {
            return call;
          }
          return isOpaqueValuePart(part) ?
            c.AF.createOperatorExpression('str', [ part.expression ]) :
            stringValueOf(part);
        },
      },
      [Algebra.ExpressionTypes.OPERATOR]: {
        transform(call) {
          const [ argument ] = call.args;
          return call.operator === 'str' && isVariableExpression(argument) ?
            stringValueOf(argument.term) :
            call;
        },
      },
      // The pattern of an EXISTS binds its variables otherwise, and its BINDs and FILTERs read their own inputs
      [Algebra.ExpressionTypes.EXISTENCE]: leaveExistencePatterns,
    },
  });
}
