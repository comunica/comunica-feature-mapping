import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';
import { MAPPING_FUNCTION_SIGNATURES } from '../MappingFunctionNames';
import { termFalse, termTrue } from './operationhelpers';
import { objectRange, predicateRange, subjectRange } from './RangeSet';
import { datatypeString, DF, tripleTerm } from './rdfDatatypes';
import type { TransformationContext } from './transformContext';
import { termIsStaticTerm } from './typeGuards';
import { operationTransformer } from './utils';

/**
 * Splits an expression into the operands of the `&&` or `||` it nests at its top level.
 * @param expression - The expression to split
 * @param operator - The operator to split on
 * @param accumulator - The operands collected so far, filled in by the recursion
 * @returns the operands, the expression itself when it is not that operator
 */
function splitOnOperator(
  expression: Algebra.Expression,
  operator: '&&' | '||',
  accumulator: Algebra.Expression[],
): Algebra.Expression[] {
  if (expression.subType === Algebra.ExpressionTypes.OPERATOR && expression.operator === operator) {
    for (const operand of expression.args) {
      splitOnOperator(operand, operator, accumulator);
    }
  } else {
    accumulator.push(expression);
  }
  return accumulator;
}

/**
 * Splits a filter expression on top level logical conjunctions (`&&`), implementing (SDecompI):
 * `FILTER_{R1 && R2}(A) == FILTER_R1(FILTER_R2(A))`.
 * @param expression - The condition to split
 * @returns the conjuncts
 */
export function splitConjunction(expression: Algebra.Expression): Algebra.Expression[] {
  return splitOnOperator(expression, '&&', []);
}

/**
 * Splits an expression on its top level logical disjunctions (`||`), however they nest.
 * @param expression - The expression to split
 * @returns the disjuncts
 */
export function splitDisjunction(expression: Algebra.Expression): Algebra.Expression[] {
  return splitOnOperator(expression, '||', []);
}

/**
 * Combines a non-empty list of expressions with `&&` or `||`, nested to the left as the parser nests them.
 * @param c - Object containing the algebra factory
 * @param operator - The operator to combine them with
 * @param expressions - The operands to combine
 * @returns the combined expression
 */
function joinOnOperator(
  c: Pick<TransformationContext, 'AF'>,
  operator: '&&' | '||',
  expressions: Algebra.Expression[],
): Algebra.Expression {
  return expressions.reduce((joined, expression) => c.AF.createOperatorExpression(operator, [ joined, expression ]));
}

/**
 * Combines a non-empty list of expressions into a single conjunction (`&&`).
 * @param c - Object containing the algebra factory
 * @param expressions - The conjuncts to combine
 * @returns the conjunction
 */
export function conjunctionOf(
  c: Pick<TransformationContext, 'AF'>,
  expressions: Algebra.Expression[],
): Algebra.Expression {
  return joinOnOperator(c, '&&', expressions);
}

/**
 * Combines a non-empty list of expressions into a single disjunction (`||`).
 * @param c - Object containing the algebra factory
 * @param expressions - The disjuncts to combine
 * @returns the disjunction
 */
export function disjunctionOf(
  c: Pick<TransformationContext, 'AF'>,
  expressions: Algebra.Expression[],
): Algebra.Expression {
  return joinOnOperator(c, '||', expressions);
}

/**
 * The boolean an expression is the constant for.
 * @param expression - The expression to read, or `undefined` for an absent condition
 * @returns the boolean, or `undefined` when it is not a boolean constant
 */
export function booleanConstantOf(expression: Algebra.Expression | undefined): boolean | undefined {
  if (expression?.subType !== Algebra.ExpressionTypes.TERM) {
    return undefined;
  }
  if (expression.term.equals(termTrue)) {
    return true;
  }
  return expression.term.equals(termFalse) ? false : undefined;
}

/** The operators that give an `xsd:boolean` unless they raise an error. */
export const booleanOperators: ReadonlySet<string> = new Set(`
  ! != && < <= = > >= || bound contains haslang haslangdir in isblank isiri isliteral isnumeric istriple isuri
  langmatches notin regex sameterm strends strstarts
`.trim().split(/\s+/u));

/**
 * Whether an expression gives an `xsd:boolean` unless it raises an error, so it is its own effective boolean value.
 * @param expression - The expression to check
 * @returns whether it is boolean-valued
 */
export function isBooleanValued(expression: Algebra.Expression): boolean {
  return expression.subType === Algebra.ExpressionTypes.EXISTENCE ||
    (expression.subType === Algebra.ExpressionTypes.OPERATOR && booleanOperators.has(expression.operator));
}

/**
 * Drops a `true &&` or `false ||` that only casts its other operand to a boolean, keeping its effective boolean value.
 * @param expression - An expression that is read by its effective boolean value, such as a FILTER condition
 * @returns the cast operand, or the expression itself when it casts nothing
 */
export function withoutBooleanCast(expression: Algebra.Expression): Algebra.Expression {
  if (expression.subType !== Algebra.ExpressionTypes.OPERATOR ||
    (expression.operator !== '&&' && expression.operator !== '||')) {
    return expression;
  }
  const identityValue = expression.operator === '&&';
  const castOperands = expression.args.filter(argument => booleanConstantOf(argument) !== identityValue);
  return castOperands.length === 1 ? castOperands[0] : expression;
}

/**
 * Folds an `&&` or `||` by its constant operands, which it reads by their effective boolean value: an absorbing one
 * decides it, and a neutral one is dropped where that keeps the boolean it gives.
 * @param c - The context with the factory to create expressions with
 * @param operator - `&&` or `||`
 * @param args - Its operands
 * @returns the folded expression
 */
export function foldLogicalOperator(
  c: Pick<TransformationContext, 'AF'>,
  operator: '&&' | '||',
  args: Algebra.Expression[],
): Algebra.Expression {
  const operands = args.map(withoutBooleanCast);
  // False and anything is false, and true or anything is true, also where the other operand raises an error.
  const absorbingValue = operator === '||';
  if (operands.some(operand => booleanConstantOf(operand) === absorbingValue)) {
    return createBooleanExpression(c, absorbingValue);
  }
  const remaining = operands.filter(operand => booleanConstantOf(operand) !== !absorbingValue);
  if (remaining.length === 0) {
    return createBooleanExpression(c, !absorbingValue);
  }
  // `true && b` and `false || b` are `b` where `b` is boolean-valued, and cast `b` to a boolean otherwise.
  if (remaining.length === 1 && isBooleanValued(remaining[0])) {
    return remaining[0];
  }
  return c.AF.createOperatorExpression(operator, remaining.length > 1 ? remaining : operands);
}

/**
 * Creates the constant `true` or `false` expression, as an `xsd:boolean` term.
 * @param c - The transformation context
 * @param value - The boolean to write
 * @returns the term expression
 */
export function createBooleanExpression(c: Pick<TransformationContext, 'AF'>, value: boolean): Algebra.Expression {
  return c.AF.createTermExpression(value ? termTrue : termFalse);
}

/**
 * The operators whose value is not a function of the solution mapping they are evaluated on, so that two
 * evaluations of one expression may disagree. `NOW` is deliberately absent - "all calls to [it] in any one
 * query execution must return the same value" (SPARQL 1.1 §17.4.5.1) - where `BNODE` is present because
 * §17.4.2.14 fixes a blank node per solution mapping *and* argument.
 */
export const unstableOperators = new Set([ 'bnode', 'rand', 'uuid', 'struuid' ]);

/**
 * Finds a call of an unstable function in an operation.
 * @param operation - The operation to read
 * @returns the name of the first unstable function it calls, or `undefined` when it calls none
 */
export function unstableFunctionCalledBy(operation: Algebra.Operation): string | undefined {
  let unstableFunction: string | undefined;
  holdsExpression(operation, (expression) => {
    if (expression.subType === Algebra.ExpressionTypes.OPERATOR && unstableOperators.has(expression.operator)) {
      unstableFunction = expression.operator;
    }
    return unstableFunction !== undefined;
  });
  return unstableFunction;
}

/**
 * Whether an expression is a pure function of the variables it reads: asked twice about the same values, it
 * gives the same answer. Strictly weaker than "the same value in every solution", which is
 * `isStableExpression(c, e) && collectVariableNames(c.astTransformer, e).size === 0`.
 * @param c - The transformation context
 * @param expression - The expression to check
 * @returns whether it is stable
 */
export function isStableExpression(c: TransformationContext, expression: Algebra.Expression): boolean {
  return !holdsExpression(expression, (held) => {
    if (held.subType === Algebra.ExpressionTypes.OPERATOR) {
      return unstableOperators.has(held.operator);
    }
    if (held.subType === Algebra.ExpressionTypes.NAMED) {
      // Of the extension functions, only those of mappings are known, any other is opaque.
      return !MAPPING_FUNCTION_SIGNATURES.has(held.name.value);
    }
    // An EXISTS is stable per solution, but it reads `vars(P)` of a nested pattern rather than anything
    // visible in the expression tree, and it is evaluated against the active graph. Nothing holding one
    // moves until that is worked out - the pushdown carries the same TODO.
    // TODO(phase 4): give EXISTENCE a reads-set and let it be stable where the active graph does not change.
    // An aggregate or a wildcard cannot occur in a BIND, and neither is a function of one solution mapping.
    return held.subType === Algebra.ExpressionTypes.EXISTENCE ||
      held.subType === Algebra.ExpressionTypes.AGGREGATE ||
      held.subType === Algebra.ExpressionTypes.WILDCARD;
  });
}

/**
 * Whether a node holds an expression a test accepts anywhere inside it, the pattern of an EXISTS included.
 * @param node - The expression or operation to read
 * @param accepts - The test an expression has to pass
 * @returns whether it holds one
 */
export function holdsExpression(
  node: Algebra.Operation,
  accepts: (expression: Algebra.Expression) => boolean,
): boolean {
  let found = false;
  const test = { preVisitor: (expression: Algebra.Expression) => {
    found = accepts(expression);
    return { shortcut: found };
  } };
  operationTransformer.visitNode(node, { [Algebra.Types.EXPRESSION]: test });
  return found;
}

/**
 * Whether an expression is a stable, rewrite-time function of constant arguments, so it evaluates to one
 * constant term. Meant for a bottom-up pass: a static argument is by then already such a term, so this is
 * decided from the direct arguments without recursing. `NOW` is excluded - it is constant per execution but
 * its value is only fixed at execution time, not at rewrite time.
 * @param expression - The expression to inspect
 * @returns whether the expression folds to a constant term
 */
export function foldsToConstantTerm(expression: Algebra.Expression): boolean {
  function argumentsAreConstant(args: Algebra.Expression[]): boolean {
    return args.every(argument => argument.subType === Algebra.ExpressionTypes.TERM && termIsStaticTerm(argument.term));
  }
  switch (expression.subType) {
    case Algebra.ExpressionTypes.OPERATOR:
      return expression.operator !== 'now' && !unstableOperators.has(expression.operator) &&
        argumentsAreConstant(expression.args);
    case Algebra.ExpressionTypes.NAMED:
      return MAPPING_FUNCTION_SIGNATURES.has(expression.name.value) && argumentsAreConstant(expression.args);
    default:
      // A term already is a constant; an EXISTS, aggregate, or wildcard never folds to one.
      return false;
  }
}

/**
 * Whether two expressions are the same expression, structurally, which the algebra ships no helper for -
 * `Canonicalizer` only renames blank nodes. An `existence` is never equal to anything.
 * @param left - One expression
 * @param right - The other
 * @returns whether they are structurally equal
 */
export function expressionsEqual(left: Algebra.Expression, right: Algebra.Expression): boolean {
  // A question about the expression itself rather than about what it evaluates to, which is what the merge
  // and UNION rules of the pull-up ask ("every branch carries *this* bind"). Generate-and-compare would
  // answer a different one, two expressions printing the same being neither necessary nor sufficient for
  // the trees to agree. And a nested pattern is deliberately not walked into: comparing there would mean
  // operation equality, a bigger promise than any caller needs.
  if (left.subType !== right.subType) {
    return false;
  }
  switch (left.subType) {
    case Algebra.ExpressionTypes.TERM:
      return left.term.equals((<Algebra.TermExpression> right).term);
    case Algebra.ExpressionTypes.OPERATOR: {
      const other = <Algebra.OperatorExpression> right;
      return left.operator === other.operator && argumentsEqual(left.args, other.args);
    }
    case Algebra.ExpressionTypes.NAMED: {
      const other = <Algebra.NamedExpression> right;
      return left.name.equals(other.name) && argumentsEqual(left.args, other.args);
    }
    case Algebra.ExpressionTypes.AGGREGATE: {
      const other = <Algebra.AggregateExpression> right;
      return left.aggregator === other.aggregator && left.distinct === other.distinct &&
        left.separator === other.separator && expressionsEqual(left.expression, other.expression);
    }
    case Algebra.ExpressionTypes.WILDCARD:
      return true;
    case Algebra.ExpressionTypes.EXISTENCE:
      return false;
  }
}

/**
 * Whether two argument lists hold the same expressions, pairwise and in order.
 * @param left - One argument list
 * @param right - The other
 * @returns whether they are equal
 */
function argumentsEqual(left: readonly Algebra.Expression[], right: readonly Algebra.Expression[]): boolean {
  return left.length === right.length && left.every((arg, index) => expressionsEqual(arg, right[index]));
}

/**
 * Whether an expression holds an `EXISTS` or a `NOT EXISTS` anywhere inside it, which is the one
 * sub-expression nothing may be substituted into.
 * @param expression - The expression to read
 * @returns whether it holds one
 */
export function containsExistenceExpression(expression: Algebra.Expression): boolean {
  return holdsExpression(expression, held => held.subType === Algebra.ExpressionTypes.EXISTENCE);
}

/**
 * Whether an expression asks `bound(?name)` anywhere inside it. `BOUND` is the only built-in whose grammar
 * takes a bare `Var`, so it is the one reader a term may not be written into: `bound(<ex://a>)` is not a
 * query.
 * @param expression - The expression to read
 * @param name - The variable to look for
 * @returns whether it is asked about
 */
export function asksBoundOfVariable(expression: Algebra.Expression, name: string): boolean {
  return holdsExpression(expression, held => held.subType === Algebra.ExpressionTypes.OPERATOR &&
    held.operator === 'bound' && held.args.some(argument =>
    isVariableExpression(argument) && argument.term.value === name));
}

/**
 * Whether an expression is a variable, as a term expression.
 * @param expression - The expression to check
 * @returns whether it is a term expression holding a variable
 */
export function isVariableExpression(expression: Algebra.Expression): expression is Algebra.TermExpression {
  return expression.subType === Algebra.ExpressionTypes.TERM && expression.term.termType === 'Variable';
}

/** The term types each position of a triple term admits, in the order `TRIPLE()` takes its arguments. */
const triplePositionRanges = [ subjectRange, predicateRange, objectRange ];

/**
 * The term an expression *constructs*, which is one thing spelled two ways: a term expression is a
 * construction of itself, and so is `TRIPLE(s, p, o)` over three arguments that are constructions in turn,
 * which the parser keeps distinct from the `<<( s p o )>>` it means.
 * @param expression - The expression to read
 * @returns the term it constructs, or `undefined` when it constructs none
 */
export function constructedTermOf(expression: Algebra.Expression): RDF.Term | undefined {
  if (expression.subType === Algebra.ExpressionTypes.TERM) {
    return expression.term;
  }
  // `constantFoldOperator` already folds a `TRIPLE()` of three *ground* terms into the term it is; this is
  // the same fold with variables left in, which is what makes the two spellings interchangeable for a
  // rewrite that moves or writes in the construction rather than evaluating it.
  if (expression.subType === Algebra.ExpressionTypes.OPERATOR && expression.operator === 'triple' &&
    expression.args.length === 3) {
    // A nested `TRIPLE()` is read the same way, so `TRIPLE(?s, :p, TRIPLE(?a, :q, ?b))` is the construction
    // `<<( ?s :p <<( ?a :q ?b )>> )>>` like the mixed spelling `TRIPLE(?s, :p, <<( ?a :q ?b )>>)` is.
    const components = expression.args.map(argument => constructedTermOf(argument));
    // A ground component the position cannot hold makes the construction *raise*, and no `<<( … )>>` spells
    // that - so it stays a `TRIPLE()` rather than becoming a triple term no generator could print. That
    // includes a nested construction outside the object position, the only one admitting a triple term. A
    // variable is left to the ranges, which is where {@link cpMetaOf} decides it.
    if (components.some((component, index) => component === undefined ||
        (component.termType !== 'Variable' && !triplePositionRanges[index].has(component.termType)))) {
      // Needed for valid grammar
      return undefined;
    }
    return tripleTerm(components[0]!, components[1]!, components[2]!);
  }
  return undefined;
}

/**
 * Whether an expression is an IRI spelled out as a term.
 * @param expression - The expression to check
 * @returns whether it is a term expression holding a NamedNode
 */
export function isIriExpression(expression: Algebra.Expression):
    expression is Algebra.Expression & { term: { termType: 'NamedNode' }} {
  return expression.subType === Algebra.ExpressionTypes.TERM && expression.term.termType === 'NamedNode';
}

/**
 * Creates `bound(?x)`.
 * @param c - Object containing the algebra factory
 * @param name - The variable's name
 * @returns the condition
 */
export function boundExpression(c: Pick<TransformationContext, 'AF'>, name: string): Algebra.Expression {
  return c.AF.createOperatorExpression('bound', [ c.AF.createTermExpression(DF.variable(name)) ]);
}

/**
 * Creates `!bound(?x)`.
 * @param c - Object containing the algebra factory
 * @param name - The variable's name
 * @returns the condition
 */
export function unboundExpression(c: Pick<TransformationContext, 'AF'>, name: string): Algebra.Expression {
  return c.AF.createOperatorExpression('!', [ boundExpression(c, name) ]);
}

/**
 * Creates `sameTerm(expression, term)`.
 * @param c - Object containing the algebra factory
 * @param expression - One side of the equality
 * @param term - The other
 * @returns the condition
 */
export function sameTermExpression(
  c: Pick<TransformationContext, 'AF'>,
  expression: Algebra.Expression,
  term: RDF.Term,
): Algebra.Expression {
  return c.AF.createOperatorExpression('sameterm', [ expression, c.AF.createTermExpression(term) ]);
}

/**
 * Creates `sameTerm(STR(?v), "s")`, the condition that a variable has a string value.
 * @param c - Object containing the algebra factory
 * @param name - The variable's name
 * @param stringValue - The string value
 * @returns the condition
 */
export function stringValueCondition(
  c: Pick<TransformationContext, 'AF'>,
  name: string,
  stringValue: string,
): Algebra.Expression {
  const stringOfVariable = c.AF.createOperatorExpression('str', [ c.AF.createTermExpression(DF.variable(name)) ]);
  return sameTermExpression(c, stringOfVariable, DF.literal(stringValue));
}

/**
 * Reads a condition `sameTerm(STR(?v), "s")`, with its operands in either order.
 * @param expression - The expression to read
 * @returns the variable's name and string value, or `undefined` for another expression
 */
export function getStringValueCondition(
  expression: Algebra.Expression,
): { name: string; stringValue: string } | undefined {
  if (expression.subType !== Algebra.ExpressionTypes.OPERATOR || expression.operator !== 'sameterm') {
    return undefined;
  }
  const [ left, right ] = expression.args;
  for (const [ stringOfVariable, stringValue ] of [[ left, right ], [ right, left ]]) {
    if (stringOfVariable.subType === Algebra.ExpressionTypes.OPERATOR && stringOfVariable.operator === 'str' &&
      stringOfVariable.args[0].subType === Algebra.ExpressionTypes.TERM &&
      stringOfVariable.args[0].term.termType === 'Variable' &&
      stringValue.subType === Algebra.ExpressionTypes.TERM && stringValue.term.termType === 'Literal' &&
      stringValue.term.datatype.equals(datatypeString)) {
      return { name: stringOfVariable.args[0].term.value, stringValue: stringValue.term.value };
    }
  }
  return undefined;
}
