import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';
import { asAccess, componentOf } from './accesses';
import { termVars } from './certainlyBoundVars';
import { asksBoundOfVariable, createBooleanExpression } from './expressionHelpers';
import { tripleTerm } from './rdfDatatypes';
import type { TransformationContext } from './transformContext';

/**
 * Write a term into an expression in place of a variable that every solution binds to it, or leaves unbound.
 * An EXISTS, and `bound` of an uncertain variable, are left as they are, as they read an unbound variable differently.
 * @param c The context, with the factory to create expressions with.
 * @param expression The expression.
 * @param variableName The variable.
 * @param term The term.
 * @param certainlyBound If every solution binds the variable, so `bound` of it is true and accessors read the term.
 * @return The expression with the term in place of the variable.
 */
export function substituteTermInExpression(
  c: Pick<TransformationContext, 'AF'>,
  expression: Algebra.Expression,
  variableName: string,
  term: RDF.Term,
  certainlyBound: boolean,
): Algebra.Expression {
  switch (expression.subType) {
    case Algebra.ExpressionTypes.TERM: {
      const substituted = substituteTermInTerm(expression.term, variableName, term);
      return substituted === expression.term ? expression : c.AF.createTermExpression(substituted);
    }
    case Algebra.ExpressionTypes.OPERATOR: {
      // `bound` takes a variable, so it is only decided for a certainly bound one.
      if (expression.operator === 'bound' && asksBoundOfVariable(expression, variableName)) {
        return certainlyBound ? createBooleanExpression(c, true) : expression;
      }
      const read = certainlyBound ? readAccessOfTerm(expression, variableName, term) : undefined;
      return read === undefined ?
        c.AF.createOperatorExpression(expression.operator, expression.args
          .map(argument => substituteTermInExpression(c, argument, variableName, term, certainlyBound))) :
        c.AF.createTermExpression(read);
    }
    case Algebra.ExpressionTypes.NAMED:
      return c.AF.createNamedExpression(expression.name, expression.args
        .map(argument => substituteTermInExpression(c, argument, variableName, term, certainlyBound)));
    case Algebra.ExpressionTypes.AGGREGATE:
      return {
        ...expression,
        expression: substituteTermInExpression(c, expression.expression, variableName, term, certainlyBound),
      };
    default:
      return expression;
  }
}

/**
 * Write a term into another term in place of a variable, also within triple terms.
 * @param subject The term to write into.
 * @param variableName The variable.
 * @param term The term to write.
 * @return The term with the variable replaced, or the same term if it does not hold the variable.
 */
function substituteTermInTerm(subject: RDF.Term, variableName: string, term: RDF.Term): RDF.Term {
  if (subject.termType === 'Variable') {
    return subject.value === variableName ? term : subject;
  }
  if (subject.termType !== 'Quad' || !termVars(subject).has(variableName)) {
    return subject;
  }
  return tripleTerm(
    substituteTermInTerm(subject.subject, variableName, term),
    substituteTermInTerm(subject.predicate, variableName, term),
    substituteTermInTerm(subject.object, variableName, term),
  );
}

/**
 * Read an accessor chain such as `SUBJECT(OBJECT(?x))` off the term a variable is bound to.
 * @param expression The expression.
 * @param variableName The variable.
 * @param term The term it is bound to.
 * @return The component, or undefined if the expression reads no position of the variable, or the term has none.
 */
function readAccessOfTerm(expression: Algebra.Expression, variableName: string, term: RDF.Term): RDF.Term | undefined {
  const access = asAccess(expression);
  if (access === undefined || access.name !== variableName) {
    return undefined;
  }
  return access.positions.reduce<RDF.Term | undefined>(
    (component, position) => component === undefined ? undefined : componentOf(component, position),
    term,
  );
}
