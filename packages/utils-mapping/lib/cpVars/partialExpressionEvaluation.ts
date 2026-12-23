import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';
import { isKnownWellTyped } from '../LexicalSpace';
import { getConstantGeneratedTerm, getStringValue, getToIriPartText } from '../TermGenerators';
import type { Access } from './accesses';
import { asAccess, componentOf } from './accesses';
import { asTermTypeTest, isAssertableTerm } from './assertions';
import {
  booleanConstantOf,
  constructedTermOf,
  createBooleanExpression,
  foldLogicalOperator,
  isIriExpression,
  isVariableExpression,
} from './expressionHelpers';
import type { RangeSet } from './RangeSet';
import { asAssertableTermType } from './RangeSet';
import type { TriplePosition } from './rdfDatatypes';
import { DF, triplePositions, xsd } from './rdfDatatypes';
import { isSubsetOf, unionSets } from './setUtils';
import { isToIriPart } from './substitution';
import type { TransformationContext } from './transformContext';

/**
 * What an {@link AssertionConjunction} decides about the expressions it is substituted into.
 *
 * A *view* rather than a map of terms, because a conjunction knows things no map can hold: `SUBJECT(?o)`
 * may be decided where `?o` is not, and `?o` may be known to be a triple term without any term for it being
 * known at all. It stays a view of *terms* though - an open shape may never be substituted into an
 * expression (S3), the positions nobody named having no variable to write.
 */
export interface AssertionView {
  /** The term the access is fixed to, or the variable that reads its value most directly. */
  resolve: (access: Access) => RDF.Term | undefined;
  /**
   * The term types left to the access, when the access is proven bound - `undefined` otherwise, and absent
   * altogether for a view that decides no kinds of term at all.
   *
   * Boundedness is what makes both directions of `isIRI(a)` foldable: it is `false` of a bound term of
   * another kind, but an *error* of an unbound one, and an error is not `false` in every context.
   */
  typeRange?: (access: Access) => RangeSet | undefined;
  /** The variables proven bound, which is what makes `bound(?x)` and `sameTerm(?x, ?x)` decidable. */
  bound: ReadonlySet<string>;
}

/**
 * Substitutes assertions (theta) into an expression and folds what becomes constant: `simplify(R[theta])`.
 *
 * Substitution is *not* uniform textual replacement: `BOUND` is the only SPARQL built-in whose grammar
 * takes a bare `Var` instead of an `Expression`, so `bound(?x)` becomes `true` rather than the
 * ungrammatical `BOUND(<ex://p>)`.
 * @param c - The transformation context
 * @param expression - The expression to substitute into
 * @param assertions - What the conjunction decides about it
 * @param cVars - The variables certainly bound where the expression is evaluated, which is the only thing
 * that decides `sameTerm(?x, ?x)`; the conjunction proves a few more of them by itself
 * @returns the substituted, folded expression
 */
export function substituteInExpression(
  c: TransformationContext,
  expression: Algebra.Expression,
  assertions: AssertionView,
  cVars: ReadonlySet<string>,
): Algebra.Expression {
  return substitute(c, expression, assertions, unionSets([ cVars, assertions.bound ]));
}

/**
 * The recursive half of {@link substituteInExpression}, over an expression tree.
 * @param c - The transformation context
 * @param expression - The expression to substitute into
 * @param assertions - What the conjunction decides about it
 * @param boundVariables - The variables known to be bound here
 * @returns the substituted, folded expression
 */
function substitute(
  c: TransformationContext,
  expression: Algebra.Expression,
  assertions: AssertionView,
  boundVariables: ReadonlySet<string>,
): Algebra.Expression {
  // Only the folds the pushdown depends on are done here, synchronously. Evaluating arbitrary static
  // operators (`1 + 2`, `CONCAT(...)`, ...) is left to the fold-static-expressions actor.
  const { AF } = c;
  switch (expression.subType) {
    case Algebra.ExpressionTypes.TERM: {
      const assertedValue = substitutedTerm(expression.term, assertions);
      return assertedValue === undefined ? expression : AF.createTermExpression(assertedValue);
    }
    case Algebra.ExpressionTypes.OPERATOR: {
      // MANDATORY, not cosmetic: the grammar of BOUND takes a Var, so the term may not be substituted.
      if (expression.operator === 'bound' &&
        expression.args.length === 1 &&
        expression.args[0].subType === Algebra.ExpressionTypes.TERM &&
        expression.args[0].term.termType === 'Variable' &&
        assertions.bound.has(expression.args[0].term.value)) {
        return createBooleanExpression(c, true);
      }
      // An accessor chain is read *before* its argument is substituted into: `SUBJECT(?o)` may be decided
      // where `?o` is not, the shape of `?o` having a term in that position and none in the others. What
      // the chain reads is a term here, never an open shape (S3).
      const decided = decidedByAccess(c, expression, assertions);
      if (decided !== undefined) {
        return decided;
      }
      return constantFoldOperator(c, expression.operator, expression.args
        .map(arg => substitute(c, arg, assertions, boundVariables)), boundVariables);
    }
    case Algebra.ExpressionTypes.EXISTENCE:
      // TODO: work out how to propagate an assertion into the pattern of an EXISTS.
      return expression;
    case Algebra.ExpressionTypes.NAMED: {
      const call = AF.createNamedExpression(expression.name, expression.args.map((arg, index) => {
        const substituted = substitute(c, arg, assertions, boundVariables);
        if (isToIriPart(expression, index) && isVariableExpression(arg) !== isVariableExpression(substituted)) {
          // `to-iri` encodes a part that is a variable only, so a term in its place is the text it would insert
          // This behavior is how we translate the template semantics of RML to SPARQL
          const text = isVariableExpression(arg) && substituted.subType === Algebra.ExpressionTypes.TERM ?
            getToIriPartText(expression, substituted.term) :
            undefined;
          return text === undefined ? arg : AF.createTermExpression(DF.literal(text));
        }
        return substituted;
      }));
      // A term generator of fixed text only is the term it generates, unless it fails the query
      const generated = getConstantGeneratedTerm(call);
      return generated === undefined ? call : AF.createTermExpression(generated);
    }
    case Algebra.ExpressionTypes.AGGREGATE:
      return {
        ...expression,
        expression: substitute(c, expression.expression, assertions, boundVariables),
      };
    default:
      return expression;
  }
}

/**
 * Substitutes theta into the term of a term expression, writing a triple term out one component at a time.
 *
 * No position is checked, deliberately: a component the position cannot hold makes the *construction*
 * raise, leaving its target unbound, which is exactly what the variable it replaces would have done. Only a
 * pattern refuses such a term outright ({@link substituteInTerm}), a pattern that cannot match being an
 * emptiness rather than an error.
 * @param term - The term to substitute into
 * @param assertions - What the conjunction decides about it
 * @returns the substituted term, or `undefined` where the conjunction decides nothing about it
 */
function substitutedTerm(term: RDF.Term, assertions: AssertionView): RDF.Term | undefined {
  if (term.termType === 'Variable') {
    return assertions.resolve({ name: term.value, positions: []});
  }
  if (term.termType !== 'Quad') {
    return undefined;
  }
  const subject = substitutedTerm(term.subject, assertions);
  const predicate = substitutedTerm(term.predicate, assertions);
  const object = substitutedTerm(term.object, assertions);
  const graph = substitutedTerm(term.graph, assertions);
  if (subject === undefined && predicate === undefined && object === undefined && graph === undefined) {
    return undefined;
  }
  return DF.quad(
    <RDF.Quad_Subject> (subject ?? term.subject),
    <RDF.Quad_Predicate> (predicate ?? term.predicate),
    <RDF.Quad_Object> (object ?? term.object),
    <RDF.Quad_Graph> (graph ?? term.graph),
  );
}

/**
 * Reads an accessor chain such as `OBJECT(SUBJECT(?o))`, or a term type test of one, against what Θ decides, before
 * its argument is substituted into. These folds are what keep the pass idempotent (S7).
 * @param c - The transformation context
 * @param expression - The expression to read
 * @param assertions - What the conjunction decides about it
 * @returns what it folds to, or `undefined` when the conjunction decides it not at all
 */
function decidedByAccess(
  c: TransformationContext,
  expression: Algebra.OperatorExpression,
  assertions: AssertionView,
): Algebra.Expression | undefined {
  // Read as a test only where the view decides term types at all: this runs on every operator.
  const test = assertions.typeRange === undefined ? undefined : asTermTypeTest(expression);
  if (test !== undefined) {
    const rangeOfAccess = assertions.typeRange?.(test.access);
    if (rangeOfAccess === undefined) {
      return undefined;
    }
    const { range } = test.assertion;
    // `⊆` answers it `true`, an empty meet answers it `false`, and anything between leaves it standing.
    if (isSubsetOf(rangeOfAccess, range)) {
      return createBooleanExpression(c, true);
    }
    return rangeOfAccess.meet(range).size > 0 ? undefined : createBooleanExpression(c, false);
  }
  const access = asAccess(expression);
  const decided = access === undefined ? undefined : assertions.resolve(access);
  return decided === undefined ? undefined : c.AF.createTermExpression(decided);
}

/**
 * The term an argument spells out, when it is a ground one.
 * @param expression - The expression to read
 * @returns the term, or `undefined` for anything else
 */
export function exprAsGroundedTerm(expression: Algebra.Expression): RDF.Term | undefined {
  return expression.subType === Algebra.ExpressionTypes.TERM && isAssertableTerm(expression.term) ?
    expression.term :
    undefined;
}

/**
 * Whether `=` of a term with itself is known to be true. It is an error for an ill-typed literal, false for a NaN, and
 * compares a triple term by its positions.
 * @param term - The term to check
 * @returns whether it is, never for a literal with a direction, which Comunica does not find equal to itself
 */
function equalsItself(term: RDF.Term): boolean {
  switch (term.termType) {
    case 'Quad':
      return triplePositions.every(position => equalsItself(term[position]));
    case 'Literal':
      return !term.direction && isKnownWellTyped(term.value, term.datatype.value) &&
        !(term.value === 'NaN' && term.datatype.value === `${xsd}double`);
    default:
      return true;
  }
}

/**
 * Constant-folds an operator expression whose arguments are (partly) constant.
 *
 * Only deterministic, side-effect free operators may be folded: `rand`, `uuid`, `struuid`, `bnode` and
 * `now` must survive to evaluation, and anything not listed is rebuilt unchanged. Only the folds sound
 * under SPARQL's error handling are applied - notably `=` folds to `true` for two identical terms that
 * equal themselves, but never to `false`, comparing unsupported datatypes raising an error, and an error is not `false`
 * in every context (`COALESCE(Error, false, true) == false`).
 * @param c - The transformation context
 * @param operator - The operator to fold
 * @param args - Its arguments, already substituted into
 * @param boundVariables - The variables known to be bound here, which is the only thing that makes
 * `sameTerm(?x, ?x)` decidable: it is `true` of a bound `?x` and an *error* of an unbound one
 * @returns the folded expression, or the operator rebuilt over its arguments
 */
export function constantFoldOperator(
  c: TransformationContext,
  operator: string,
  args: Algebra.Expression[],
  boundVariables: ReadonlySet<string>,
): Algebra.Expression {
  switch (operator) {
    case 'subject':
    case 'predicate':
    case 'object': {
      // A position of a triple term written out: `SUBJECT(<<( :a :b :c )>>)` is `:a`. Of anything else it
      // is an error, which is `false` in a FILTER and has no term to fold to, so it is left standing.
      const groundedTerm = args.length === 1 ? exprAsGroundedTerm(args[0]) : undefined;
      const component = groundedTerm === undefined ?
        undefined :
        componentOf(groundedTerm, <TriplePosition> operator);
      if (component !== undefined) {
        return c.AF.createTermExpression(component);
      }
      break;
    }
    case 'isiri':
    case 'isuri':
    case 'isblank':
    case 'isliteral':
    case 'istriple': {
      // Decidable of any ground term, and of a ground term only: these answer `false` rather than
      // erroring, so both directions fold.
      const groundedTerm = args.length === 1 ? exprAsGroundedTerm(args[0]) : undefined;
      if (groundedTerm !== undefined) {
        return createBooleanExpression(c, groundedTerm.termType === asAssertableTermType(operator));
      }
      break;
    }
    case 'str': {
      // The string value of an IRI or literal, as a condition on the string value of a variable reads it
      const groundedTerm = args.length === 1 ? exprAsGroundedTerm(args[0]) : undefined;
      const stringValue = groundedTerm === undefined ? undefined : getStringValue(groundedTerm);
      if (stringValue !== undefined) {
        return c.AF.createTermExpression(DF.literal(stringValue));
      }
      break;
    }
    case 'triple': {
      // A construction of three ground terms *is* the triple term, unless no triple term can hold them -
      // and then it raises, which leaves the target of a BIND unbound and a FILTER false, neither of
      // which a term folds to.
      const construction = c.AF.createOperatorExpression(operator, args);
      const constructed = constructedTermOf(construction);
      return constructed !== undefined && isAssertableTerm(constructed) ?
        c.AF.createTermExpression(constructed) :
        construction;
    }
    case 'sameterm': {
      // Evaluate sameTerm if LHS and RHS are static terms
      const [ left, right ] = args;
      if (args.length === 2 &&
                left.subType === Algebra.ExpressionTypes.TERM && isAssertableTerm(left.term) &&
                right.subType === Algebra.ExpressionTypes.TERM && isAssertableTerm(right.term)) {
        return createBooleanExpression(c, left.term.equals(right.term));
      }
      // The residual a unification leaves behind: substituting `?s ↦ ?o` turns `sameTerm(?s, ?o)` into
      // `sameTerm(?o, ?o)`. Only decidable for a variable certainly bound here - an unbound `?a` makes
      // `sameTerm(?a, ?a)` an error rather than `true`.
      if (args.length === 2 &&
                left.subType === Algebra.ExpressionTypes.TERM && left.term.termType === 'Variable' &&
                right.subType === Algebra.ExpressionTypes.TERM && right.term.equals(left.term) &&
                boundVariables.has(left.term.value)) {
        return createBooleanExpression(c, true);
      }
      break;
    }
    case '=': {
      if (args.length !== 2) {
        break;
      }
      const [ left, right ] = args;
      // `=` is, worst case RDFterm-equal/ sameValue -- which raises a type error when *both* of its arguments
      // are literals, and of different types. But, for IRIs, if not sameTerm, then false.
      if (isIriExpression(left) || isIriExpression(right)) {
        return constantFoldOperator(c, 'sameterm', args, boundVariables);
      }
      // Everywhere else only the *positive* answer of `sameTerm` carries over: identical terms are
      // equal, but distinct ones may be equal by value, or raise the type error `sameTerm` never does.
      // Some terms do not even equal themselves, and a variable may be bound to one.
      const leftTerm = exprAsGroundedTerm(left);
      if (leftTerm !== undefined && equalsItself(leftTerm) && exprAsGroundedTerm(right)?.equals(leftTerm)) {
        return createBooleanExpression(c, true);
      }
      break;
    }
    case '!': {
      const operand = args.length === 1 ? booleanConstantOf(args[0]) : undefined;
      if (operand !== undefined) {
        return createBooleanExpression(c, !operand);
      }
      break;
    }
    case '&&':
    case '||':
      return foldLogicalOperator(c, operator, args);
    default:
      break;
  }
  return c.AF.createOperatorExpression(operator, args);
}
