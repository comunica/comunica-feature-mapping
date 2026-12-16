import type * as RDF from '@rdfjs/types';
import type { Algebra as A, Algebra } from '@traqula/algebra-transformations-1-2';
import { algebraUtils, ExpressionTypes, Types } from '@traqula/algebra-transformations-1-2';
import { getMappingSourceVariables, isMappingSource } from '../Algebra';
import { MAPPING_FUNCTION_SIGNATURES } from '../MappingFunctionNames';
import type { CallShapeDescriber } from '../termShapes/TermShape';
import { getTermShapeOfTerm } from '../termShapes/TermShape';
import { booleanOperators, constructedTermOf, splitConjunction, splitDisjunction } from './expressionHelpers';
import {
  asAssertableTermType,
  blankNodeRange,
  emptyRange,
  graphRange,
  iriRange,
  literalRange,
  objectRange,
  predicateRange,
  RangeSet,
  rangeOfPosition,
  serviceNameRange,
  subjectRange,
  tripleTermRange,
} from './RangeSet';
import { isTriplePosition, xsd } from './rdfDatatypes';
import type { SSet } from './setUtils';
import { differenceSets, intersectSets, isSubsetOf, unionSets } from './setUtils';
import type { TransformationContext } from './transformContext';
import { collectVariableNames, operationTransformer } from './utils';

/**
 * What an operation binds, as one structure: its **key set is exactly the variables in scope** - what
 * `SELECT *` expands to, the `pVars` - and the range stored for one is the term types it can hold *when it
 * is bound*.
 *
 * Key presence and range are independent on purpose, which is what makes the merge sound. A key at
 * {@link emptyRange} is a variable in scope that provably never binds, and it has to stay a key:
 * `pVars(Empty_S) := S`. A rewrite may still shrink the scope of an empty operation, as
 * {@link transformations/filterFalse!transformFilterFalse} does. A `FILTER(!bound(?x))` likewise bottoms
 * `?x` rather than dropping it, `?x` staying in scope.
 */
export class VRanges extends Map<string, RangeSet> {
  /**
   * The term types `name` can be bound to here.
   * @param name - The variable to look up
   * @returns its range, {@link emptyRange} when it is not in scope at all, since a variable this operation
   * cannot bind takes no value in any of its solutions
   */
  public rangeOf(name: string): RangeSet {
    return this.get(name) ?? emptyRange;
  }

  /**
   * Whether no solution here binds `name`: it is out of scope, or in scope with a range no term satisfies.
   * @param name - The variable to check
   * @returns whether it never binds; anything reading assertions against an operation wants those two as one
   * fact, `bound(?x)` being false either way
   */
  public neverBinds(name: string): boolean {
    return this.rangeOf(name).size === 0;
  }

  /**
   * Whether some solution here can bind `name`: it is in scope and has a term left to take. The dual of
   * {@link neverBinds}, for the licences and guards that read the fact positively.
   * @param name - The variable to check
   * @returns whether it can bind
   */
  public canBind(name: string): boolean {
    return !this.neverBinds(name);
  }

  /**
   * Brings `name` into scope and narrows what is known about it: the variable has to satisfy both.
   * @param name - The variable to narrow
   * @param range - The term types it also has to satisfy
   */
  public narrow(name: string, range: RangeSet): void {
    this.set(name, (this.get(name) ?? objectRange).meet(range));
  }

  /**
   * Brings `names` into scope without saying anything about the terms they take.
   * @param names - The variables to bring into scope
   */
  public addAtTop(names: Iterable<string>): void {
    for (const name of names) {
      if (!this.has(name)) {
        this.set(name, objectRange);
      }
    }
  }
}

/**
 * What an operation binds: the variables every solution of it binds, and the scope with a range per
 * variable ({@link VRanges}).
 */
export interface CPMeta {
  cVars: SSet;
  vRanges: VRanges;
}

/**
 * The ranges of the operands an operation *merges* - a BGP, a JOIN: a union of the variables in scope, but
 * an intersection of their ranges where possible.
 *
 * Only an operand that binds the variable *certainly* narrows it: its binding is in every solution, so
 * whatever else merges has to agree with it. Where no operand is certain the ranges **unite** instead, one
 * of them possibly being what leaves the variable unbound.
 * @param inputs - The metadata of the operands
 * @returns the merged ranges
 */
function intersectRanges(inputs: readonly CPMeta[]): VRanges {
  const result = new VRanges();
  const certainRanges = rangesPerName(inputs.map(input =>
    [ ...input.cVars ].map((name): [string, RangeSet] => [ name, input.vRanges.rangeOf(name) ])));
  for (const [ name, ranges ] of rangesPerName(inputs.map(input => input.vRanges))) {
    const certain = certainRanges.get(name);
    if (certain === undefined) {
      result.set(name, RangeSet.join(ranges));
    } else {
      for (const range of certain) {
        result.narrow(name, range);
      }
    }
  }
  return result;
}

/**
 * Collect the ranges of each variable over some operands, in one pass.
 * @param operands - Per operand, its variables with their ranges
 * @returns per variable, its ranges in the order of the operands
 */
function rangesPerName(operands: Iterable<Iterable<[string, RangeSet]>>): Map<string, RangeSet[]> {
  const result = new Map<string, RangeSet[]>();
  for (const operand of operands) {
    for (const [ name, range ] of operand) {
      const ranges = result.get(name);
      if (ranges === undefined) {
        result.set(name, [ range ]);
      } else {
        ranges.push(range);
      }
    }
  }
  return result;
}

/**
 * What the join of some operands binds.
 * @param inputs - The metadata of the operands
 * @returns the metadata of their join
 */
export function joinedMeta(inputs: readonly CPMeta[]): CPMeta {
  return { cVars: unionSets(inputs.map(input => input.cVars)), vRanges: intersectRanges(inputs) };
}

/**
 * What an operation binds of some variables only, as a projection on them keeps.
 * @param meta - The metadata of the operation
 * @param names - The variables to keep
 * @returns the restricted metadata
 */
function metaRestrictedTo(meta: CPMeta, names: SSet): CPMeta {
  return {
    cVars: intersectSets([ meta.cVars, names ]),
    vRanges: new VRanges([ ...meta.vRanges ].filter(([ name ]) => names.has(name))),
  };
}

/**
 * The range of a variable after a BIND or an aggregate writes it. A variable its input may bind already, as the outer
 * solution of an EXISTS does, may keep its value: SPARQL 1.2 leaves such a write undefined.
 * @param name - The variable written
 * @param written - The range of the value written
 * @param input - The metadata of the solutions written in
 * @returns the range of the variable afterwards
 */
function rangeAfterWrite(name: string, written: RangeSet, input: CPMeta): RangeSet {
  return input.vRanges.has(name) ? RangeSet.join([ input.vRanges.rangeOf(name), written ]) : written;
}

/**
 * The ranges of the branches an operation *chooses between*: a variable takes the type of whichever branch
 * produced the solution, so the ranges are unioned.
 * @param inputs - The metadata of the branches
 * @returns the united ranges, a branch that does not have the variable in scope contributing nothing rather
 * than the top
 */
function unionRanges(inputs: readonly CPMeta[]): VRanges {
  return new VRanges([ ...rangesPerName(inputs.map(input => input.vRanges)) ]
    .map(([ name, ranges ]) => [ name, RangeSet.join(ranges) ]));
}

/**
 * Narrows the range of every variable of `term` by the position it occupies, recursing into a triple term
 * with the positions of its components.
 * @param target - The ranges to narrow
 * @param term - The term to read
 * @param range - The range the term itself occupies
 */
function narrowTermRanges(target: VRanges, term: RDF.Term, range: RangeSet): void {
  if (term.termType === 'Variable') {
    target.narrow(term.value, range);
  } else if (term.termType === 'Quad') {
    narrowTermRanges(target, term.subject, subjectRange);
    narrowTermRanges(target, term.predicate, predicateRange);
    narrowTermRanges(target, term.object, objectRange);
  }
}

/**
 * The ranges a single quad pattern imposes on the variables it holds, which are exactly its scope.
 * @returns its ranges
 */
function patternRanges(pattern: { subject: RDF.Term; predicate: RDF.Term; object: RDF.Term; graph: RDF.Term }):
VRanges {
  const result = new VRanges();
  narrowTermRanges(result, pattern.subject, subjectRange);
  narrowTermRanges(result, pattern.predicate, predicateRange);
  narrowTermRanges(result, pattern.object, objectRange);
  narrowTermRanges(result, pattern.graph, graphRange);
  return result;
}

/** The range of the value of each operator its arguments do not decide; an operator missing here can be any term. */
const operatorRanges = new Map<string, RangeSet>([
  ...[ ...booleanOperators ].map(operator => <const> [ operator, literalRange ]),
  ...([
    [ literalRange, `
      * + - / abs ceil day floor hours minutes month rand round seconds strlen uminus uplus year
      concat encode_for_uri lang langdir lcase md5 replace sha1 sha256 sha384 sha512 str strafter strbefore struuid
      substr tz ucase
      now strdt strlang strlangdir timezone
    ` ],
    [ iriRange, 'datatype iri uri uuid' ],
    [ blankNodeRange, 'bnode' ],
    [ tripleTermRange, 'triple' ],
  ] satisfies [RangeSet, string][]).flatMap(([ range, operators ]) =>
    operators.trim().split(/\s+/u).map(operator => <const> [ operator, range ])),
]);

/** What the range analysis reads of a {@link TransformationContext}. */
export type RangeContext =
  Pick<TransformationContext, 'cpMetaCache' | 'existenceScope' | 'expressionRange' | 'generalizedRdf'>;

/**
 * The term types an expression can evaluate to for an engine that replaces no error with a value, reading its
 * subexpressions through the context.
 * @param c - The context whose `expressionRange` reads the subexpressions
 * @param expression - The expression, like `?v`, `STR(?v)` or `COUNT(?v)`
 * @param input - The metadata of the solutions it is evaluated over; where it is absent, a variable can be any term
 * @returns the range, the top where the expression does not decide a term type
 */
export function standardExpressionRange(
  c: Pick<RangeContext, 'expressionRange' | 'generalizedRdf'>,
  expression: Algebra.Expression,
  input?: CPMeta,
): RangeSet {
  switch (expression.subType) {
    case ExpressionTypes.TERM: {
      if (expression.term.termType !== 'Variable') {
        // A constant is exactly one term, which its shape says for an IRI or a literal.
        const termShape = getTermShapeOfTerm(expression.term);
        return new RangeSet([ expression.term.termType ], termShape && [ termShape ]);
      }
      // A variable the input does not have in scope is never bound, so neither is the target: the bottom
      // {@link VRanges.rangeOf} reports for it is exactly right.
      return input?.vRanges.rangeOf(expression.term.value) ?? objectRange;
    }
    case ExpressionTypes.OPERATOR: {
      // COALESCE gives one of its arguments, IF one of its branches, so the range is the union of theirs.
      if (expression.operator === 'coalesce' || expression.operator === 'if') {
        const choices = expression.operator === 'if' ? expression.args.slice(1) : expression.args;
        return RangeSet.join(choices.map(choice => c.expressionRange(c, choice, input)));
      }
      // An accessor gives what its position of a triple term holds, which any term may in generalized RDF.
      if (isTriplePosition(expression.operator)) {
        return rangeOfPosition(expression.operator, c.generalizedRdf);
      }
      return operatorRanges.get(expression.operator) ?? objectRange;
    }
    case ExpressionTypes.AGGREGATE: {
      // MIN, MAX and SAMPLE give one of the values they aggregate, the others compute a literal.
      return [ 'max', 'min', 'sample' ].includes(expression.aggregator) ?
        c.expressionRange(c, expression.expression, input) :
        literalRange;
    }
    case ExpressionTypes.EXISTENCE: {
      return literalRange;
    }
    case ExpressionTypes.NAMED: {
      // A function of the XSD namespace is a cast to one of its datatypes.
      return MAPPING_FUNCTION_SIGNATURES.get(expression.name.value)?.range ??
        (expression.name.value.startsWith(xsd) ? literalRange : objectRange);
    }
    default: {
      return objectRange;
    }
  }
}

/**
 * Create the ranges of expressions that also give the shape that a function declares for the result of a call of
 * itself, so that a variable bound to such a call only meets terms that the call can give.
 * @param describeCallShape Gives the shape that a function declares for a call of itself.
 * @return The term types and shapes an expression can evaluate to, which are those of {@link standardExpressionRange}
 *   for anything but a call with a declared shape.
 */
export function createShapedExpressionRange(describeCallShape: CallShapeDescriber): typeof standardExpressionRange {
  return (c, expression, input) => {
    if (expression.subType === ExpressionTypes.NAMED) {
      const termShape = describeCallShape(expression.name.value, expression.args);
      if (termShape !== undefined) {
        return new RangeSet([ termShape.termType ], [ termShape ]);
      }
    }
    return standardExpressionRange(c, expression, input);
  };
}

/**
 * Whether constructing this triple term is guaranteed to yield a term rather than an evaluation error.
 * @param term - The triple term being constructed
 * @param vRanges - What the input binds
 * @returns whether every component is certainly a term its position admits
 */
function constructionCannotFail(term: RDF.BaseQuad, vRanges: VRanges): boolean {
  function admits(component: RDF.Term, position: RangeSet): boolean {
    if (component.termType === 'Variable') {
      // Every termType the variable can still take has to be one the position admits. The bottom range
      // would pass that vacuously, so it is ruled out first: nothing binds the variable there, and a
      // construction over something that never has a value is not one to call infallible.
      return vRanges.canBind(component.value) &&
        [ ...vRanges.rangeOf(component.value) ].every(type => position.has(type));
    }
    if (component.termType === 'Quad') {
      // A quad can be in this position and that quad construction cannot fail.
      return position.has('Quad') && constructionCannotFail(component, vRanges);
    }
    return position.has(component.termType);
  }
  return admits(term.subject, subjectRange) &&
    admits(term.predicate, predicateRange) &&
    admits(term.object, objectRange) &&
    // A triple term has no graph: the slot is an RDF/JS artefact and is always the default graph. A quad
    // with a real one is not something `<<( … )>>` can construct, so nothing here calls it infallible.
    term.graph.termType === 'DefaultGraph';
}

/**
 * Whether a term as written evaluates in every solution of an operation: its variables are certainly bound, and a
 * triple term in it cannot fail to construct, which it does where a component is no term its position admits.
 * @param term - The term, like `?v`, `<ex://c>` or `<<( ?s ?p ?o )>>`
 * @param input - The metadata of the operation it is evaluated over
 * @returns whether it certainly evaluates
 */
function termCertainlyEvaluates(term: RDF.Term, input: CPMeta): boolean {
  return isSubsetOf(termVars(term), input.cVars) &&
    (term.termType !== 'Quad' || constructionCannotFail(term, input.vRanges));
}

/**
 * Whether an expression evaluates in every solution of an operation: a term it constructs certainly evaluates, it is a
 * mapping function of arguments that certainly evaluate within its domain, or it is `SUBJECT`, `PREDICATE` or `OBJECT`
 * of an expression that certainly evaluates to a triple term.
 * @param c - The context whose `expressionRange` gives what an accessor reads
 * @param expression - The expression, like `?v`, `<<( ?s ?p ?o )>>` or `SUBJECT(?v)`
 * @param input - The metadata of the operation it is evaluated over
 * @returns whether it certainly evaluates, `false` where it cannot tell
 */
export function expressionCertainlyEvaluates(c: RangeContext, expression: Algebra.Expression, input: CPMeta): boolean {
  // Read through {@link constructedTermOf}, so that `<<( s p o )>>` and `TRIPLE(s, p, o)` are the same fact here.
  const constructed = constructedTermOf(expression);
  if (constructed !== undefined) {
    return termCertainlyEvaluates(constructed, input);
  }
  const signature = expression.subType === ExpressionTypes.NAMED ?
    MAPPING_FUNCTION_SIGNATURES.get(expression.name.value) :
    undefined;
  if (signature !== undefined) {
    return (<Algebra.NamedExpression> expression).args.every(argument =>
      expressionCertainlyEvaluates(c, argument, input) &&
      isSubsetOf(c.expressionRange(c, argument, input), signature.domain));
  }
  if (expression.subType !== ExpressionTypes.OPERATOR || !isTriplePosition(expression.operator) ||
    expression.args.length !== 1) {
    return false;
  }
  // An accessor only raises on an argument that is no triple term.
  const [ argument ] = expression.args;
  if (!expressionCertainlyEvaluates(c, argument, input)) {
    return false;
  }
  const range = c.expressionRange(c, argument, input);
  return range.size > 0 && isSubsetOf(range, tripleTermRange);
}

/**
 * Get what an operation binds, cached per operation, existence scope and ranges, as a pass builds new operations.
 * @param c The context, with what an expression binds and the existence scope to join in.
 * @param op The operation.
 * @return What it binds.
 */
export function cpMetaOf(c: RangeContext, op: Algebra.Operation): CPMeta {
  const cached = c.cpMetaCache.get(op);
  // Metadata computed in another scope, or with other ranges, does not hold here.
  if (cached !== undefined && cached.existenceScope === c.existenceScope &&
    cached.expressionRange === c.expressionRange && cached.generalizedRdf === c.generalizedRdf) {
    return cached;
  }
  const outsideScope = computeCpMetaOutsideExistenceScope(c, op);
  const meta: ScopedCPMeta = {
    ...c.existenceScope !== undefined && !aggregatesOver(op) ?
      joinedMeta([ outsideScope, c.existenceScope ]) :
      outsideScope,
    existenceScope: c.existenceScope,
    expressionRange: c.expressionRange,
    generalizedRdf: c.generalizedRdf,
  };
  c.cpMetaCache.set(op, meta);
  return meta;
}

/**
 * Whether an operation is a GROUP, or a HAVING, select expression or ORDER BY over one. Its solutions hold only the
 * group keys and aggregates, not the solution an EXISTS is evaluated for, which SPARQL 1.2 joins into groups only.
 * @param op - The operation to read
 * @returns whether it aggregates
 */
function aggregatesOver(op: Algebra.Operation): boolean {
  switch (op.type) {
    case Types.GROUP: {
      return true;
    }
    case Types.FILTER:
    case Types.EXTEND:
    case Types.ORDER_BY: {
      return aggregatesOver(op.input);
    }
    default: {
      return false;
    }
  }
}

/** Cached metadata, with the existence scope and ranges it was computed with. */
export type ScopedCPMeta = CPMeta & Pick<RangeContext, 'existenceScope' | 'expressionRange' | 'generalizedRdf'>;

/** The types of operations without solution mappings of their own, such as query forms, updates and paths. */
const typesWithoutSolutions = new Set<string>([
  Types.ASK,
  Types.INV,
  Types.NPS,
  Types.ADD,
  Types.COMPOSITE_UPDATE,
  Types.CLEAR,
  Types.CONSTRUCT,
  Types.COPY,
  Types.DELETE_INSERT,
  Types.CREATE,
  Types.DESCRIBE,
  Types.DROP,
  Types.EXPRESSION,
  Types.LINK,
  Types.LOAD,
  Types.MOVE,
  Types.ONE_OR_MORE_PATH,
  Types.ALT,
  Types.ZERO_OR_MORE_PATH,
  Types.ZERO_OR_ONE_PATH,
  Types.NOP,
  Types.SEQ,
]);

/**
 * Compute what {@link cpMetaOf} caches, without joining in the existence scope.
 * @param c The context, with what an expression binds.
 * @param op The operation.
 * @return What it binds.
 */
function computeCpMetaOutsideExistenceScope(c: RangeContext, op: Algebra.Operation): CPMeta {
  switch (op.type) {
    case Types.BGP: {
      // Every pattern of a BGP has to match at once, so a variable occurring in several of them takes
      // the one type all of its occurrences admit.
      return joinedMeta(op.patterns.map(pattern => cpMetaOf(c, pattern)));
    } case Types.PATTERN: {
      return {
        cVars: unionSets([ op.subject, op.predicate, op.object, op.graph ].map(termVars)),
        vRanges: patternRanges(op),
      };
    } case Types.PATH: {
      const vars = unionSets([ op.subject, op.object, op.graph ].map(termVars));
      // A path says nothing about the type of its subject and object - `?lit ^:p ?s` legitimately starts at
      // a literal, and a zero-length path returns whatever the other side held - so only the graph narrows.
      const ranges = new VRanges();
      ranges.addAtTop(vars);
      for (const name of termVars(op.graph)) {
        ranges.narrow(name, graphRange);
      }
      return { cVars: vars, vRanges: ranges };
    } case Types.JOIN: {
      // Note the inversion against `cVars`: a join *merges* compatible mappings, so a variable several
      // operands can bind holds one value satisfying all of them - the ranges intersect where the
      // certainties unite. (For a union it is the other way around, see below.)
      return joinedMeta(op.input.map(input => cpMetaOf(c, input)));
    } case Types.UNION: {
      const inputs = op.input.map(input => cpMetaOf(c, input));
      return {
        // A variable is only certain when every branch binds it, but any branch may bind it.
        cVars: intersectSets(inputs.map(input => input.cVars)),
        // The other half of the inversion: a solution comes from exactly *one* branch, so the value of a
        // variable is whatever that branch gave it - the ranges unite where the certainties intersect.
        vRanges: unionRanges(inputs),
      };
    } case Types.MINUS: {
      // The right-hand side of a MINUS contributes no binding at all to the result, not even a
      // possible one - its variables are out of scope above it.
      return cpMetaOf(c, op.input[0]);
    } case Types.LEFT_JOIN: {
      // OPTIONAL only certainly binds whatever its left-hand (required) side binds.
      const [ left, right ] = op.input.map(input => cpMetaOf(c, input));
      // Where the left binds the variable *certainly* it is the left that decides its value in every
      // solution, the right hand side only ever contributing a compatible mapping. Where it does not, a
      // mapping of the left leaving it unbound merges with one of the right that binds it, so the right's
      // range is reachable too and the two unite. The key sets unite either way, which is what keeps the
      // scope of the OPTIONAL right.
      const ranges = new VRanges(left.vRanges);
      for (const [ name, range ] of right.vRanges) {
        if (!left.cVars.has(name)) {
          ranges.set(name, RangeSet.join([ ranges.rangeOf(name), range ]));
        }
      }
      return { cVars: left.cVars, vRanges: ranges };
    } case Types.PROJECT: {
      const projected = new Set(op.variables.map(variable => variable.value));
      // A projection only drops variables, so what it keeps still takes the values the input gave it -
      // and dropping one is now dropping its key, which is what takes it out of scope.
      return metaRestrictedTo(cpMetaOf(c, op.input), projected);
    } case Types.GROUP: {
      // Only the grouping keys and the aggregate targets survive the grouping. A key is certain only
      // when the input binds it certainly: grouping on an unbound variable yields a group in which it
      // stays unbound. An aggregate may raise an evaluation error, so its target is never certain.
      const keys = new Set(op.variables.map(variable => variable.value));
      const input = cpMetaOf(c, op.input);
      // A grouping key keeps holding the value of the input, an aggregate target what the aggregate computes.
      // Only the keys and the aggregate targets stay in scope, and an aggregate writing over a key wins. A key is in
      // scope also where the input never binds it, as over FILTER(FALSE).
      const ranges = new VRanges([ ...keys ].map(name => [ name, input.vRanges.rangeOf(name) ]));
      for (const aggregate of op.aggregates) {
        const target = aggregate.variable.value;
        ranges.set(target, rangeAfterWrite(target, c.expressionRange(c, aggregate, input), input));
      }
      return {
        // COUNT is the one aggregate that cannot fail: it counts the bound, non-error values of its
        // argument, so it yields an integer.
        // All others can end up with an error value leaving their target unbound.
        cVars: unionSets([
          intersectSets([ input.cVars, keys ]),
          new Set(op.aggregates
            .filter(aggregate => aggregate.aggregator === 'count')
            .map(aggregate => aggregate.variable.value)),
        ]),
        vRanges: ranges,
      };
    } case Types.VALUES: {
      // The column is spelled out, so its range is exactly the types it holds - the tightest this gets.
      // An all-UNDEF column lands on the bottom: declared by the VALUES, so in scope, yet never bound.
      const ranges = new VRanges();
      for (const variable of op.variables) {
        ranges.set(variable.value, new RangeSet(op.bindings
          .map(binding => binding[variable.value])
          .filter(value => value !== undefined)
          .map(value => value.termType)));
      }
      return {
        // A VALUES variable is certainly bound only if every row provides a value for it.
        cVars: new Set(op.variables
          .filter(variable => op.bindings.every(binding => binding[variable.value] !== undefined))
          .map(variable => variable.value)),
        vRanges: ranges,
      };
    } case Types.EXTEND: {
      const input = cpMetaOf(c, op.input);
      const certain = new Set(input.cVars);
      if (expressionCertainlyEvaluates(c, op.expression, input)) {
        certain.add(op.variable.value);
      }
      // The EXTEND brings its target into scope, and what the expression yields overrides whatever the
      // input had to say about it - binding an already bound variable is an error, not a narrowing.
      const ranges = new VRanges(input.vRanges);
      const written = c.expressionRange(c, op.expression, input);
      ranges.set(op.variable.value, rangeAfterWrite(op.variable.value, written, input));
      return { cVars: certain, vRanges: ranges };
    } case Types.FILTER: {
      // The variables of an EXISTS stay inside it, so a filter never adds a possible binding.
      // However: depending on the filter, we can say something on vars being present.
      // Also filters cVars for `!bound(?x)`
      // Keep in mind: Filter False is a special case.
      const input = cpMetaOf(c, op.input);
      const unbound = variablesImpliedUnboundBy(op.expression);
      const implied = rangesImpliedBy(c, op.expression, input);
      // A filter only drops solutions, so what survives holds what the input put there, narrowed by what the
      // condition confines it to. A variable out of scope stays out: the condition never holds for it.
      // A `!bound(?x)` leaves `?x` in scope but never bound.
      const ranges = new VRanges(input.vRanges);
      for (const [ name, range ] of implied) {
        if (ranges.has(name)) {
          ranges.narrow(name, range);
        }
      }
      for (const name of unbound) {
        if (ranges.has(name)) {
          ranges.set(name, emptyRange);
        }
      }
      return { cVars: differenceSets(unionSets([ input.cVars, new Set(implied.keys()) ]), unbound), vRanges: ranges };
    } case Types.GRAPH: {
      // Asserting on the graph variable selects one graph, so it is in scope above the GRAPH.
      const input = cpMetaOf(c, op.input);
      const graphVars = termVars(op.name);
      // The graph variable is bound to the name of a graph, which is a NamedNode or a BlankNode - the
      // join with `{?g ↦ uᵢ}` binds it in every solution, so that much always holds.
      //
      // What the *pattern* says about it only holds on top of that where the pattern binds it certainly.
      // Where it does not, the solutions leaving it unbound down there take the graph name and nothing
      // else, so `P`'s range does not narrow: `GRAPH ?g { ?x ?p ?o OPTIONAL { VALUES (?x ?g) { (:a "l") } } }`
      // binds `?g` to a graph name whenever the OPTIONAL misses, where intersecting reports it as never bound.
      const ranges = new VRanges(input.vRanges);
      for (const name of graphVars) {
        if (input.cVars.has(name)) {
          ranges.narrow(name, graphRange);
        } else {
          ranges.set(name, graphRange);
        }
      }
      return { cVars: unionSets([ input.cVars, graphVars ]), vRanges: ranges };
    } case Types.SERVICE: {
      const input = cpMetaOf(c, op.input);
      const ranges = new VRanges(input.vRanges);
      for (const name of termVars(op.name)) {
        ranges.narrow(name, serviceNameRange);
      }
      // A SILENT service that fails is replaced by a single empty solution, so no variable is certain.
      return { cVars: op.silent ? new Set<string>() : input.cVars, vRanges: ranges };
    }
    case Types.DISTINCT:
    case Types.REDUCED:
    case Types.SLICE:
    case Types.ORDER_BY:
    case Types.FROM: {
      // These only drop or reorder solutions, they never change which variables a solution binds.
      return cpMetaOf(c, (<A.Single> <A.Operation> op).input);
    }
    default:
      return typesWithoutSolutions.has(op.type) ?
          { cVars: new Set<string>(), vRanges: new VRanges() } :
        extensionOperationMeta(op);
  }
}

/**
 * Get what an operation of a type outside the SPARQL algebra binds: a SOURCE each of its variables to a literal in
 * every solution, and any other operation possibly every variable it holds, at any term.
 * @param op The operation.
 * @return What it binds.
 */
function extensionOperationMeta(op: object): CPMeta {
  if (isMappingSource(op)) {
    const vRanges = new VRanges(getMappingSourceVariables(op).map(variable => [ variable.value, literalRange ]));
    return { cVars: new Set(vRanges.keys()), vRanges };
  }
  const vRanges = new VRanges();
  vRanges.addAtTop(collectVariableNames(operationTransformer, op));
  return { cVars: new Set<string>(), vRanges };
}

/**
 * The term types an operator confines a variable argument to where it holds.
 * @param c - The context whose `expressionRange` reads the other argument of a `SAMETERM`
 * @param expression - The operator, like `ISIRI(?x)` or `SAMETERM(?x, ?y)`
 * @param index - The position of the variable among its arguments
 * @param input - The metadata of the solutions it is evaluated over
 * @returns the range, `undefined` where the operator does not confine its argument
 */
function rangeConfinedBy(c: RangeContext, expression: A.OperatorExpression, index: number, input: CPMeta):
RangeSet | undefined {
  switch (expression.operator) {
    case 'bound': {
      // Bound to any term.
      return objectRange;
    }
    case 'sameterm': {
      // The same term as the other argument.
      return c.expressionRange(c, expression.args[1 - index], input);
    }
    default: {
      const termType = asAssertableTermType(expression.operator);
      return termType === undefined ? undefined : new RangeSet([ termType ]);
    }
  }
}

/**
 * The variables a filter condition can only hold for when they are bound, each with the term types it confines them to.
 * @param c - The context whose `expressionRange` reads the other argument of a `SAMETERM`
 * @param expression - The condition to read
 * @param input - The metadata of the solutions it is evaluated over
 * @returns those variables with their range, a disjunction keeping only what every disjunct confines
 */
function rangesImpliedBy(c: RangeContext, expression: A.Expression, input: CPMeta): VRanges {
  const implied = new VRanges();
  const conjuncts = splitConjunction(expression);
  if (conjuncts.length > 1) {
    for (const conjunct of conjuncts) {
      for (const [ name, range ] of rangesImpliedBy(c, conjunct, input)) {
        implied.narrow(name, range);
      }
    }
    return implied;
  }
  const disjuncts = splitDisjunction(expression);
  if (disjuncts.length > 1) {
    // An erroring disjunct does not fail the disjunction where another one holds.
    const disjunctRanges = disjuncts.map(disjunct => rangesImpliedBy(c, disjunct, input));
    for (const name of intersectSets(disjunctRanges.map(ranges => new Set(ranges.keys())))) {
      implied.set(name, RangeSet.join(disjunctRanges.map(ranges => ranges.rangeOf(name))));
    }
    return implied;
  }
  if (expression.subType !== ExpressionTypes.OPERATOR) {
    return implied;
  }
  for (const [ index, arg ] of expression.args.entries()) {
    const range = rangeConfinedBy(c, expression, index, input);
    if (range !== undefined && arg.subType === ExpressionTypes.TERM && arg.term.termType === 'Variable') {
      implied.narrow(arg.term.value, range);
    }
  }
  return implied;
}

/**
 * Collects the variables a filter condition can only hold for when they are *unbound*.
 * @param expression - The condition to read
 * @param agg - The variables collected so far, filled in by the recursion
 * @returns those variables
 */
function variablesImpliedUnboundBy(expression: A.Expression, agg = new Set<string>()): SSet {
  if (expression.subType !== ExpressionTypes.OPERATOR) {
    return agg;
  }
  if (expression.operator === '&&') {
    for (const arg of expression.args) {
      variablesImpliedUnboundBy(arg, agg);
    }
    return agg;
  }
  if (expression.operator === '!') {
    for (const arg of expression.args) {
      if (arg.subType === ExpressionTypes.OPERATOR && arg.operator === 'bound') {
        for (const nested of arg.args) {
          if (nested.subType === ExpressionTypes.TERM && nested.term.termType === 'Variable') {
            agg.add(nested.term.value);
          }
        }
      }
    }
  }
  return agg;
}

/**
 * Collects the variables in an RDF term, recursing into quoted triples.
 * @param term - The term to read
 * @returns its variables
 */
export function termVars(term: RDF.Term): Set<string> {
  const names = new Set<string>();
  algebraUtils.forEachTermVariable(term, variable => names.add(variable.value));
  return names;
}
