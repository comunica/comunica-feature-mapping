import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';
import { FUNCTION_MAPPING_TO_IRI } from '../MappingFunctionNames';
import { asAccess, componentOf } from './accesses';
import { termVars } from './certainlyBoundVars';
import { asksBoundOfVariable, createBooleanExpression, holdsExpression } from './expressionHelpers';
import { graphRange, rangeOfPosition } from './RangeSet';
import { tripleTerm, triplePositions } from './rdfDatatypes';
import type { TransformationContext } from './transformContext';

/**
 * Check if a term can be written into an expression in place of a variable, see {@link substituteTermInExpression}.
 * `bound` of the variable needs it to be certainly bound, a triple term needs each component in a position that
 * admits it, as the construction would raise otherwise, and `to-iri` only encodes a part that is a variable.
 * @param c The context, with whether triple terms are generalized.
 * @param expression The expression.
 * @param variableName The variable.
 * @param term The term.
 * @param certainlyBound If every solution binds the variable.
 * @return If the term can be written in.
 */
export function admitsTermSubstitution(
  c: Pick<TransformationContext, 'generalizedRdf'>,
  expression: Algebra.Expression,
  variableName: string,
  term: RDF.Term,
  certainlyBound: boolean,
): boolean {
  return (certainlyBound || !asksBoundOfVariable(expression, variableName)) &&
    !holdsExpression(expression, held => encodesAsReferencedValue(held, variableName) ||
      (held.subType === Algebra.ExpressionTypes.TERM && !tripleTermAdmits(c, held.term, variableName, term)));
}

/**
 * Check if an argument of a call is a part that `to-iri` encodes as a referenced value, which it does not for a term
 * written in its place.
 * @param call The call.
 * @param argumentIndex The index of the argument.
 * @return If the argument is a variable after the base IRI and the encoding of a `to-iri` call.
 */
export function isEncodedPartOf(call: Algebra.NamedExpression, argumentIndex: number): boolean {
  const part = call.args[argumentIndex];
  return call.name.value === FUNCTION_MAPPING_TO_IRI && argumentIndex >= 2 &&
    part.subType === Algebra.ExpressionTypes.TERM && part.term.termType === 'Variable';
}

/**
 * Check if an expression is a call of `to-iri` with a variable as a part, which it encodes as a referenced value.
 * @param expression The expression.
 * @param variableName The variable.
 * @return If the call would not encode a term written in its place.
 */
function encodesAsReferencedValue(expression: Algebra.Expression, variableName: string): boolean {
  return expression.subType === Algebra.ExpressionTypes.NAMED && expression.args.some((part, index) =>
    isEncodedPartOf(expression, index) && (<Algebra.TermExpression> part).term.value === variableName);
}

/**
 * Check if writing a term into a triple term in place of a variable keeps each component in a position that admits it.
 * @param c The context, with whether triple terms are generalized.
 * @param subject The term to write into.
 * @param variableName The variable.
 * @param term The term to write.
 * @return If every position that holds the variable admits the term.
 */
function tripleTermAdmits(
  c: Pick<TransformationContext, 'generalizedRdf'>,
  subject: RDF.Term,
  variableName: string,
  term: RDF.Term,
): boolean {
  return subject.termType !== 'Quad' || triplePositions.every((position) => {
    const component = subject[position];
    return component.termType === 'Variable' && component.value === variableName ?
      rangeOfPosition(position, c.generalizedRdf).has(term.termType) :
      tripleTermAdmits(c, component, variableName, term);
  });
}

/**
 * Write a term into an expression in place of a variable that every solution binds to it, or leaves unbound.
 * Only where {@link admitsTermSubstitution} holds: `bound` of an uncertain variable, an EXISTS, and a component in a
 * position that does not admit it read an unbound variable differently, and are left as they are.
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
  const substitute = (argument: Algebra.Expression): Algebra.Expression =>
    substituteTermInExpression(c, argument, variableName, term, certainlyBound);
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
        withArguments(expression, expression.args.map(substitute)) :
        c.AF.createTermExpression(read);
    }
    case Algebra.ExpressionTypes.NAMED:
      return withArguments(expression, expression.args.map(substitute));
    case Algebra.ExpressionTypes.AGGREGATE: {
      const argument = substitute(expression.expression);
      return argument === expression.expression ? expression : { ...expression, expression: argument };
    }
    default:
      return expression;
  }
}

/**
 * Give a function call new arguments, keeping the call itself if they are the same.
 * @param expression The call.
 * @param args The new arguments.
 * @return The call with the new arguments.
 */
function withArguments<T extends Algebra.OperatorExpression | Algebra.NamedExpression>(
  expression: T,
  args: Algebra.Expression[],
): T {
  return args.every((argument, index) => argument === expression.args[index]) ? expression : { ...expression, args };
}

/**
 * Check if a term can be written into the quad patterns of a template in place of a variable, see
 * {@link substituteTermInPattern}. The term must be ground without blank nodes, which a template makes anew per
 * solution, and fit every RDF position that holds the variable, which SPARQL can only write that way.
 * @param patterns The quad patterns.
 * @param variableName The variable.
 * @param term The term.
 * @return If the term can be written in.
 */
export function patternsAdmitTermSubstitution(
  patterns: readonly Algebra.Pattern[],
  variableName: string,
  term: RDF.Term,
): boolean {
  return isGroundWithoutBlankNodes(term) && patterns.every((pattern) => {
    if (tripleTermAdmits({ generalizedRdf: false }, pattern, variableName, term)) {
      return !(pattern.graph.termType === 'Variable' && pattern.graph.value === variableName &&
        !graphRange.has(term.termType));
    }
    return false;
  });
}

/**
 * Check if a term holds no variable or blank node, also within triple terms.
 * @param term The term.
 * @return If it is ground and holds no blank node.
 */
function isGroundWithoutBlankNodes(term: RDF.Term): boolean {
  if (term.termType === 'Quad') {
    return triplePositions.every(position => isGroundWithoutBlankNodes(term[position]));
  }
  return term.termType !== 'Variable' && term.termType !== 'BlankNode';
}

/**
 * Write a term into a quad pattern in place of a variable, also within triple terms.
 * @param c The context, with the factory to create patterns with.
 * @param pattern The pattern.
 * @param variableName The variable.
 * @param term The term.
 * @return The pattern with the term in place of the variable, or the same pattern if it does not hold the variable.
 */
export function substituteTermInPattern(
  c: Pick<TransformationContext, 'AF'>,
  pattern: Algebra.Pattern,
  variableName: string,
  term: RDF.Term,
): Algebra.Pattern {
  if (!termVars(pattern).has(variableName)) {
    return pattern;
  }
  const [ subject, predicate, object, graph ] = [ pattern.subject, pattern.predicate, pattern.object, pattern.graph ]
    .map(component => substituteTermInTerm(component, variableName, term));
  return c.AF.createPattern(subject, predicate, object, graph);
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
