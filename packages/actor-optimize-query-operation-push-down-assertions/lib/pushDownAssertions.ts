import { algebraUtils } from '@comunica/utils-algebra';
import type {
  Access,
  AssertionConjunct,
  AssertionFilterContext,
  Assertions,
  DerivedVarNamer,
  EquatedGroup,
  TransformationContext,
} from '@comunica/utils-mapping';
import {
  accessId,
  asTransferSource,
  AssertionConjunction,
  assertionsCarriedBy,
  assertStrong,
  assertTermType,
  asWeakenedConjunct,
  booleanConstantOf,
  canMatchZeroLength,
  collectAssertions,
  collectVariableNames,
  compareAccesses,
  conjunctionOf,
  cpMetaOf,
  createFilterFalse,
  derivedVarNamer,
  DF,
  getInputs,
  isMappingSource,
  entailedByReading,
  hasTarget,
  impliesBound,
  isAssertableTerm,
  isOuterVariable,
  isStableExpression,
  leaveExistencePatternsPreOrder,
  rewriteInExistenceScopes,
  sameTermExpression,
  splitConjunction,
  substituteInExpression,
  substituteInPattern,
  substituteInTerm,
  targetIsAccess,
  termTypesOfReadings,
  unionSets,
  variablesOfTransferSource,
  variablesReadByConjunct,
  withInputs,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';
import type { PreOrderMappingReturn } from '@traqula/core-ast';
import type { BranchBindingsContext, JoinPartner } from './branchBindings';
import { getConstantBindings, getPartnersOfInputs, toJoinPartners } from './branchBindings';
import { pruneUnjoinableBranches } from './pruneUnjoinableBranches';

/**
 * @fileoverview Assertion filter pushdown.
 *
 * An earlier rewriting stage produces queries carrying *assertion filters*: `FILTER(sameTerm(?x, :p))`
 * fixing one variable to one term, `FILTER(sameTerm(?x, ?y))` unifying two, and `FILTER(isIRI(?x) ||
 * isBLANK(?x))` confining one to some kinds of term - the test a mapping writes for a head variable its body
 * could bind to a term its position cannot hold. Left where they are, they only discard rows at the end;
 * pushed down, they substitute into BGPs, prune VALUES rows and columns, delete UNION branches, and can turn
 * an OPTIONAL into a plain join.
 *
 * Rule names in parentheses refer to Figure 2 of Schmidt et al., "Foundations of SPARQL Query
 * Optimization" (https://dl.acm.org/doi/pdf/10.1145/1804669.1804675). Writing A⟨?x ≡ c⟩ for
 * `σ_{sameTerm(?x, c)}`, two properties drive the design: the assertion implies `bound(?x)`, so
 * (FBndII) is the only emptiness rule needed; and it is `sameTerm` rather than `=`, which is what makes
 * substituting the term into a pattern sound.
 *
 * ## What a unification adds
 *
 * `sameTerm(?x, ?y)` is an *edge* between two variables, and a chain of edges makes a **clique** that all
 * have to be equal. A clique is substituted to its lexicographically first member - `?s ?p ?o
 * FILTER(sameTerm(?s, ?o))` becomes `?o ?p ?o . BIND(?o AS ?s)`, the BIND being what keeps `pVars` exact -
 * and splitting one means splitting its *edges*, never its variables ({@link splitClique}): a clique is
 * transitively closed, so what a rule pushes down plus what it keeps has to span it again. There is no
 * sound weak form of a clique, so a rule that cannot take a whole edge sends down what the edge *entails*
 * instead - every member is bound - which is what collapses an OPTIONAL over a right-only variable. The
 * term types of a clique are entailed of every member alike, so each piece takes them of the members it
 * holds, and they are restated above only where no piece enforces them.
 *
 * ## What a triple term adds
 *
 * `sameTerm(SUBJECT(?o), ?s)` is about one *position* of `?o`, so a conjunct is about an {@link Access} and
 * what a group carries is a **shape** rather than only a term. Three consequences run through the rules:
 *
 * - **A shape is not a term, but it is a pattern.** Where a term substitutes, a shape is *materialised*
 *   ({@link AssertionConjunction.intoPattern}): written out as a triple term whose positions hold what
 *   Θ has for them and a variable coined for the rest, with a `BIND` handing the variable back the
 *   value the pattern took. Only a pattern may take one (S3), so what no pattern states stays a condition.
 * - **A shape is a range statement.** A group carrying one holds a `Quad`, and no subject, predicate or
 *   graph position does, which is what confines the nesting of shapes to the `object` chain.
 * - **An edge may read through an accessor**, and then a clique is a clique of *readings* of one value,
 *   which splits over the targets on the licence of the one variable each reading goes through.
 *
 * ## The traversal
 *
 * A pre-order traversal, so an assertion filter is handled *before* what is below it, and each step only
 * describes how the filter swaps places with the operation it sits on. The result of that swap is
 * traversed in turn, so a filter that sank into a union branch keeps sinking on its own. What travels is
 * the whole conjunction that still holds, so a plan with several assertions is rewritten in one traversal.
 *
 * Every rewrite here preserves `pVars` exactly, never shrinks `cVars`, and preserves the multiplicity of
 * every surviving mapping - which is what lets the licences be read off the metadata of the operations
 * below without recomputing anything as they are rewritten.
 *
 * ## What a residual adds
 *
 * What is no assertion over a union may be one in a branch of it: `STR(?o) = "stop 2"` asserts a literal in a branch
 * that binds ?o to strings, and empties one that binds it to the IRIs of a template. So a conjunct of a residual goes
 * to the operations below that decide it ({@link isDecidedBy}), and also stays on top unless they give every solution.
 * Elsewhere, it would only keep the joins of Comunica from binding into the operation that it filters.
 *
 * ## What a join adds
 *
 * Before the traversal descends into a join, OPTIONAL or MINUS, it asserts on each input the terms its join partners
 * bind a key to in every solution ({@link shareJoinKeys}), and then pushes those assertions as any other. Only where
 * the pushdown writes such a term into a pattern, VALUES or BIND ({@link writesAssertedTerm}): a filter would only
 * repeat the join.
 *
 * The terms are read before the inputs are rewritten, so one that a rewrite uncovers, such as the last row of a pruned
 * VALUES, is only shared by a next pass. The pass is therefore not idempotent: a fixpoint would cost more than the few
 * plans it improves.
 *
 * ## The pruning
 *
 * Last, each scope empties the union branches and join operands that never join with what they are joined with
 * ({@link pruneUnjoinableBranches}), now that they hold the assertions pushed into them.
 */

/**
 * Pushes every assertion filter in `rootOp` as deep as possible, and into every branch that permits it -
 * for a join, that may be both sides at once. A join first asserts on its operands the terms they bind its keys to
 * ({@link shareJoinKeys}). Then empties the union branches and join operands that never join
 * ({@link pruneUnjoinableBranches}).
 *
 * **Takes the root of a query, not a subtree of one.** Materialising a shape coins variables for the
 * positions nothing names, and the only thing keeping a coined name off a variable of the query is that
 * every variable of the query was collected before the pass ran. Nothing else in the pass cares, the
 * licences being read per operation, so this is the one precondition it has.
 * @param c - The transformation context
 * @param rootOp - The root of the query to rewrite
 * @returns the rewritten query
 * @example
 * // Before:
 * // SELECT * WHERE { { ?x :p ?y } UNION { ?z :q ?w } FILTER(sameTerm(?x, <ex://a>)) }
 * // After (the right branch can never bind ?x, so it becomes empty):
 * // SELECT * WHERE {
 * //   { <ex://a> <ex://p> ?y BIND(<ex://a> AS ?x) } UNION { ?z <ex://q> ?w FILTER(false) }
 * // }
 * @example
 * // Before: SELECT * WHERE { ?s ?p ?o FILTER(sameTerm(?s, ?o)) }
 * // After:  SELECT * WHERE { ?o ?p ?o . BIND(?o AS ?s) }
 */
export function pushDownAssertions<T extends Algebra.Operation>(c: TransformationContext, rootOp: T): T {
  // One namer for the whole pass, over every variable of the query as it stands *before* anything is
  // rewritten (D4). Both halves of that matter: a materialised position has to get the same name
  // wherever it is written, and a name coined against a part of the tree would collide with a variable
  // in the part that has not been met yet - which is also why this takes the root, see above.
  // Coined lazily, as only a pattern leaf takes a shape, and the pass leaves the root untouched.
  let derivedNamer: DerivedVarNamer | undefined;
  const namer: DerivedVarNamer = (representative, position) =>
    (derivedNamer ??= derivedVarNamer(collectVariableNames(c.astTransformer, rootOp)))(representative, position);
  // The conjunctions live for the pass only: they are how a filter hands its conjunction to the next `pushFilter`.
  const passContext: AssertionFilterContext = { ...c, assertionFilters: new WeakMap() };
  // The pruning comes last, so that each branch is read with the assertions pushed into it.
  return rewriteInExistenceScopes(passContext, rootOp, (scopeContext, op) => {
    // What a branch binds depends on the solution of the EXISTS it is in, so each scope reads its branches anew
    const context: BranchBindingsContext = { ...scopeContext, branchBindings: new WeakMap() };
    const shareKeys = (operation: Algebra.Operation): PreOrderMappingReturn => keep(shareJoinKeys(context, operation));
    const pushed = context.astTransformer.transformNodePreOrder<'unsafe', Algebra.Operation>(op, {
      [Algebra.Types.FILTER]: (filter: Algebra.Filter, original: Algebra.Filter) =>
        descendSharingJoinKeys(context, pushFilter(context, namer, filter, original)),
      [Algebra.Types.JOIN]: shareKeys,
      [Algebra.Types.LEFT_JOIN]: shareKeys,
      [Algebra.Types.MINUS]: shareKeys,
      [Algebra.Types.EXPRESSION]: leaveExistencePatternsPreOrder,
    });
    return pruneUnjoinableBranches(context, pushed);
  });
}

/**
 * Handles one filter met by the traversal: one carrying assertions is split first (SDecompI), so that the
 * assertions travel on their own and what is left of the condition stays on top with the strong ones
 * substituted into it (FReord), or goes to where it is decided ({@link pushResidual}).
 * @param c - The transformation context
 * @param namer - Coins the variables a materialised shape needs
 * @param filter - The copy of the filter the traversal met
 * @param original - The filter the traversal met, by which the pass knows its conjunction
 * @returns what the traversal should put in its place
 */
function pushFilter(
  c: AssertionFilterContext,
  namer: DerivedVarNamer,
  filter: Algebra.Filter,
  original: Algebra.Filter,
): PreOrderMappingReturn {
  const carried = assertionsCarriedBy(c, original);
  if (carried === undefined) {
    return pushResidual(c, filter, filter.expression, new AssertionConjunction(c));
  }
  const { assertions, residual, contradictory } = carried;
  if (contradictory) {
    // One variable cannot be two terms at once, so nothing below this can contribute anything.
    return empty(c, filter.input);
  }
  if (residual !== undefined) {
    return pushResidual(c, filter, residual, assertions);
  }
  return pushAssertions(c, namer, assertions, filter.input);
}

/**
 * Pushes the conjuncts of a residual to the operations below that decide them, where the traversal reads them anew, and
 * leaves those that are not decided for every solution on top of the assertions.
 * @param c - The context of the pass
 * @param filter - The filter that the residual is of
 * @param residual - The residual
 * @param assertions - The assertions of the filter, which the traversal still has to push
 * @returns what the traversal should put in place of the filter
 */
function pushResidual(
  c: AssertionFilterContext,
  filter: Algebra.Filter,
  residual: Algebra.Expression,
  assertions: AssertionConjunction,
): PreOrderMappingReturn {
  const conjuncts = splitConjunction(residual);
  // What a conjunct becomes below would keep a join from binding the name of a SERVICE into it. As for an assertion, a
  // variable of the outer solution of an EXISTS may not be the one of an operation below.
  const movable = (readsServiceName(filter.input) ? [] : conjuncts)
    .map(expression => ({ expression, names: [ ...collectVariableNames(c.astTransformer, expression) ]}))
    .filter(({ expression, names }) => isStableExpression(c, expression) &&
      !names.some(name => isOuterVariable(c.existenceScope, name)));
  const { operation, decided } = pushToWhereDecided(c, filter.input, movable);
  const below = assertionFilter(c, operation, assertions);
  const kept = conjuncts.filter(conjunct => !decided.includes(conjunct));
  if (kept.length === 0) {
    // Without a residual on top, the traversal still has to meet what is below it
    return { newValue: below, reTransform: true };
  }
  const expression = conjunctionOf(c, kept);
  // By its metadata, Comunica knows the filter of an OPTIONAL, which an assertion may have made a join of
  return keep(assertions.size === 0 ? { ...filter, input: below, expression } : c.AF.createFilter(below, expression));
}

/**
 * A conjunct of a residual, with the names of the variables it reads.
 */
interface ResidualConjunct {
  expression: Algebra.Expression;
  names: string[];
}

/**
 * Pushes conjuncts to the closest operations below an operation that decide them ({@link isDecidedBy}), each through
 * the inputs that are licensed for its variables ({@link isLicensed}).
 * @param c - The context of the pass
 * @param op - The operation the conjuncts filter
 * @param conjuncts - The conjuncts
 * @returns the operation with the conjuncts in place, and those that are decided for every solution of it
 */
function pushToWhereDecided(
  c: AssertionFilterContext,
  op: Algebra.Operation,
  conjuncts: ResidualConjunct[],
): { operation: Algebra.Operation; decided: Algebra.Expression[] } {
  if (conjuncts.length === 0 || !('input' in op)) {
    return { operation: op, decided: []};
  }
  const results = getInputs(op).map((input, index) => {
    const licensed = conjuncts.filter(({ names }) => names.every(name => isLicensed(c, op, index, name)));
    const decided = licensed
      .map(({ expression }) => expression)
      .filter(expression => isDecidedBy(c, expression, input));
    const below = pushToWhereDecided(c, input, licensed.filter(({ expression }) => !decided.includes(expression)));
    return {
      operation: decided.length === 0 ?
        below.operation :
        c.AF.createFilter(below.operation, conjunctionOf(c, decided)),
      decided: new Set([ ...decided, ...below.decided ]),
    };
  });
  return {
    operation: withInputs(op, results.map(({ operation }) => operation)),
    // Each solution of a union comes from one branch, and that of another operation from every licensed input
    decided: conjuncts.map(({ expression }) => expression).filter(expression => op.type === Algebra.Types.UNION ?
      results.every(({ decided }) => decided.has(expression)) :
      results.some(({ decided }) => decided.has(expression))),
  };
}

/**
 * Whether an operation decides a condition: none of its solutions satisfies it, or those that do bind a variable to one
 * term.
 * @param c - The context of the pass
 * @param condition - The condition
 * @param op - The operation
 * @returns whether it does, which is false for another assertion, such as one that equates two variables
 */
function isDecidedBy(c: AssertionFilterContext, condition: Algebra.Expression, op: Algebra.Operation): boolean {
  const carried = assertionsCarriedBy(c, c.AF.createFilter(op, condition));
  return carried !== undefined && (carried.contradictory ||
    [ ...carried.assertions.rebuildingSubstitution().values() ].some(term => isAssertableTerm(term)));
}

/**
 * Whether an input of an operation is licensed for a variable: every solution of the operation that comes from that
 * input has the value it gives the variable, so that a filter on it swaps places with the operation.
 * @param c - The transformation context
 * @param op - The operation
 * @param index - The index of the input
 * @param name - The name of the variable
 * @returns whether it is licensed, which no input of a barrier is, such as a SLICE
 */
function isLicensed(c: TransformationContext, op: Algebra.Operation, index: number, name: string): boolean {
  switch (op.type) {
    case Algebra.Types.UNION:
    case Algebra.Types.DISTINCT:
    case Algebra.Types.REDUCED:
    case Algebra.Types.ORDER_BY:
    case Algebra.Types.FILTER:
      return true;
    // Below, a variable that is not projected, or no grouping key, is another one
    case Algebra.Types.PROJECT:
    case Algebra.Types.GROUP:
      return op.variables.some(variable => variable.value === name);
    case Algebra.Types.EXTEND:
      return op.variable.value !== name;
    // A MINUS or OPTIONAL keeps the solutions of its left side only
    case Algebra.Types.MINUS:
      return index === 0;
    case Algebra.Types.LEFT_JOIN:
      return index === 0 && isLicensedInJoin(c, op.input, index, name);
    case Algebra.Types.JOIN:
      return isLicensedInJoin(c, op.input, index, name);
    default:
      return false;
  }
}

/**
 * Whether an operand of a join is licensed for a variable (FJPush): it certainly binds it, or no other operand can.
 * @param c - The transformation context
 * @param operands - The operands
 * @param index - The index of the operand
 * @param name - The name of the variable
 * @returns whether it is licensed
 */
function isLicensedInJoin(
  c: TransformationContext,
  operands: Algebra.Operation[],
  index: number,
  name: string,
): boolean {
  return cpMetaOf(c, operands[index]).cVars.has(name) || operands.every((operand, otherIndex) =>
    otherIndex === index || cpMetaOf(c, operand).vRanges.neverBinds(name));
}

/**
 * Swaps an assertion filter carrying Θ with the operation `op` right below it, per Figure 2.
 * @param c - The transformation context
 * @param namer - Coins the variables a materialised shape needs
 * @param assertions - The conjunction to push
 * @param op - The operation the filter sits on
 * @returns what the traversal should put in its place
 */
function pushAssertions(
  c: AssertionFilterContext,
  namer: DerivedVarNamer,
  assertions: AssertionConjunction,
  op: Algebra.Operation,
): PreOrderMappingReturn {
  const normalised = assertions.normalisedFor(cpMetaOf(c, op));
  if (normalised === undefined) {
    return empty(c, op);
  }
  // A conjunct on a variable of the outer solution of an EXISTS stays here: below, a rule could write a term for it, or
  // carry it past a sub-SELECT that does not project it.
  const scope = c.existenceScope?.vRanges;
  if (scope !== undefined) {
    const { inside, outside } = normalised.split(name => !scope.has(name));
    if (outside.size > 0) {
      return keep(assertionFilter(c, assertionFilter(c, op, inside), outside));
    }
  }
  if (normalised.size === 0) {
    // Handed back to the traversal, which copies it and meets a filter it is in turn.
    return { newValue: op, reTransform: true };
  }
  return swapWith(c, namer, normalised, op);
}

/**
 * The rule per operation, for a conjunction {@link AssertionConjunction.normalisedFor} has already read in
 * terms of that operation.
 *
 * Wherever the weak form is licensed, an assertion that cannot travel strongly is *demoted* rather than
 * left behind - that is the difference between reaching a BGP and stopping at the join above it. The
 * unbound and bound forms have nothing to demote to, and neither has a clique edge, so they either pass as
 * themselves or stay. {@link writesAssertedTerm} follows what this crosses.
 * @param c - The transformation context
 * @param namer - Coins the variables a materialised shape needs
 * @param assertions - The conjunction to place
 * @param op - The operation the filter sits on
 * @returns what the traversal should put in its place
 */
function swapWith(
  c: AssertionFilterContext,
  namer: DerivedVarNamer,
  assertions: AssertionConjunction,
  op: Algebra.Operation,
): PreOrderMappingReturn {
  const { AF } = c;
  switch (op.type) {
    // A BGP and a path bind all of their variables, so normalisation has made every assertion reaching
    // them strong, and a clique is substituted to its representative, except at the ends of a path that
    // {@link getZeroLengthEnds} names. Every leaf is handed the *same* conjunction; what differs is what each
    // can pay off with the rewrite it makes, and so what has to be restated over it. A pattern settles what a
    // pattern can state - a term, an equality, a shape - and no more, `isIRI(?x)` staying; a VALUES row settles
    // everything at once ({@link pruneValues}).
    case Algebra.Types.BGP: {
      // Assigning several sources leaves a union of a pattern per source in the BGP, which joins its entries.
      if ((<Algebra.Operation[]> op.patterns).some(pattern => pattern.type !== Algebra.Types.PATTERN)) {
        return { newValue: assertionFilter(c, AF.createJoin(op.patterns, false), assertions), reTransform: true };
      }
      return keep(rewritePattern(c, assertions, namer, substitution => substituteIntoPatterns(c, op, substitution)));
    }
    case Algebra.Types.PATTERN: {
      return keep(rewritePattern(
        c,
        assertions,
        namer,
        substitution => substituteIntoPatterns(c, AF.createBgp([ op ]), substitution),
      ));
    }
    case Algebra.Types.PATH: {
      return keep(rewritePattern(
        c,
        assertions,
        namer,
        substitution => substituteIntoPath(c, op, substitution),
        getZeroLengthEnds(op),
      ));
    }
    // The one leaf where all of the forms do real work, since a VALUES column may be UNDEF.
    case Algebra.Types.VALUES: {
      // After normalisation every conjunct is about a column of this VALUES anyway - a variable it does
      // not declare can never be bound here - but the split makes that a fact of this rewrite rather
      // than an invariant read off another one.
      const columns = new Set(op.variables.map(variable => variable.value));
      const { inside, outside } = assertions.split(name => columns.has(name));
      return keep(assertionFilter(c, pruneValues(c, op, inside), outside));
    }

    // (FUPush) holds unconditionally for every form - a solution of a union comes from exactly one
    // branch - so every branch gets the conjunction and keeps sinking on its own.
    case Algebra.Types.UNION: {
      return keep(AF.createUnion(op.input.map(branch => assertionFilter(c, branch, assertions)), false));
    }
    case Algebra.Types.FILTER: {
      // The conjunction we manage absorbs the assertions of the filter we pass (SDecompI),
      const collected = collectAssertions(c, op.expression, op.input, assertions);
      if (collected === undefined) {
        return empty(c, op);
      }
      return collected.residual === undefined ?
      // Nothing stays here, so the (bigger) conjunction has to be handed back to keep sinking.
          { newValue: assertionFilter(c, op.input, collected.assertions), reTransform: true } :
        pushResidual(c, op, collected.residual, collected.assertions);
    }
    case Algebra.Types.EXTEND: {
      return pushIntoExtend(c, op, assertions);
    }
    case Algebra.Types.GRAPH:
    case Algebra.Types.SERVICE: {
      return keep(pushIntoNamedOperation(c, op, assertions));
    }
    case Algebra.Types.JOIN: {
      return pushIntoJoin(c, c.AF.createJoin(op.input, true), assertions);
    }
    case Algebra.Types.LEFT_JOIN: {
      return pushIntoLeftJoin(c, op, assertions);
    }
    case Algebra.Types.MINUS: {
      // A mapping μ ∈ LHS is removed if:
      // ∃ μ' ∈ RHS . (μ and μ' are compatible) && (dom(μ) and dom(μ') are not disjoint)
      const [ left, right ] = op.input;
      return keep(AF.createMinus(
        // FMPush: the output is a subset of the LHS, so filtering it here is filtering the output.
        assertionFilter(c, left, assertions),
        // The RHS takes only the weakened form of what the LHS holds strongly ({@link admissibleOnMinusRhs}).
        assertionFilter(c, right, admissibleOnMinusRhs(assertions)),
      ));
    }
    case Algebra.Types.GROUP: {
      // An assertion on a grouping key selects whole groups, which is the same as selecting the solutions
      // those groups are formed from. Anything else stays above: filtering before the aggregation would
      // change the aggregate. An edge with one endpoint outside the keys is one of those, and kept on top
      // normalisation correctly empties the plan, that endpoint being out of scope above the GROUP.
      const { inside, outside } = assertions.split(name => isLicensed(c, op, 0, name));
      if (inside.size === 0) {
        return keep(assertionFilter(c, op, assertions));
      }
      return keep(assertionFilter(
        c,
        AF.createGroup(assertionFilter(c, op.input, inside), op.variables, op.aggregates),
        outside,
      ));
    }
    // Congruence: these do not touch which variables a solution binds. For the projection,
    // dom(Θ) ⊆ variables holds - not because a filter may not name what the projection drops, but because
    // `normalisedFor` has already met Θ with the `vRanges` of this operation, and a variable it does not
    // project never binds here: the strong forms empty the plan there and the rest are dropped, so nothing
    // naming one is left to push.
    case Algebra.Types.PROJECT:
    case Algebra.Types.DISTINCT:
    case Algebra.Types.REDUCED:
    case Algebra.Types.ORDER_BY:
    case Algebra.Types.FROM: {
      return keep({ ...op, input: assertionFilter(c, op.input, assertions) });
    }
    default: {
      // A barrier, such as a SLICE: filtering before it changes which rows fall in the window.
      return keep(assertionFilter(c, op, assertions));
    }
  }
}

/**
 * Substitutes the assertions into a BGP, {@link rewritePattern} putting back what that takes out.
 *
 * All variables of a BGP are certainly bound, so the only thing left to check is whether the terms can
 * occupy the positions they land in. BGPs are duplicate-free and substituting only restricts which
 * solutions exist, so multiplicities are preserved.
 * @param c - The transformation context
 * @param op - The BGP to substitute into
 * @param assertions - The substitution to write in
 * @returns the rewritten BGP, or the empty operation when a term can no longer occupy its position
 */
function substituteIntoPatterns(
  c: TransformationContext,
  op: Algebra.Bgp,
  assertions: Assertions,
): Algebra.Operation {
  const substituted: Algebra.Pattern[] = [];
  for (const pattern of op.patterns) {
    const replacement = substituteInPattern(c, pattern, assertions);
    if (replacement === undefined) {
      // Empty when e.g. pushing literal in subject position
      return createFilterFalse(c, op);
    }
    substituted.push(replacement);
  }
  return c.AF.createBgp(substituted);
}

/**
 * Get the ends of a path that can match zero steps between two variables, which take no term: from a fixed term, that
 * match yields the term even where the graph lacks it.
 * @param path - The path
 * @returns the names of both ends, or none if the path takes a term at its ends
 */
function getZeroLengthEnds(path: Algebra.Path): ReadonlySet<string> {
  const { subject, object } = path;
  return subject.termType === 'Variable' && object.termType === 'Variable' && canMatchZeroLength(path.predicate) ?
    new Set([ subject.value, object.value ]) :
    new Set();
}

/**
 * Substitutes the assertions into a property path, {@link rewritePattern} putting back what that takes out.
 *
 * Unlike a BGP a path may legitimately have a literal in its subject slot (`?lit ^:p ?s`), so only the
 * graph position is checked. Paths are not duplicate-free, but substituting only restricts the set of
 * start nodes and leaves the witness count of every surviving pair untouched - provided no term is written
 * into the variable ends of a path that can match zero steps ({@link getZeroLengthEnds}).
 * @param c - The transformation context
 * @param path - The path to substitute into
 * @param assertions - The substitution to write in
 * @returns the rewritten path, or the empty operation when a term can no longer occupy its position
 */
function substituteIntoPath(c: TransformationContext, path: Algebra.Path, assertions: Assertions): Algebra.Operation {
  const subject = substituteInTerm(path.subject, assertions, 'object');
  const object = substituteInTerm(path.object, assertions, 'object');
  const graph = substituteInTerm(path.graph, assertions, 'graph');
  if (subject === undefined || object === undefined || graph === undefined) {
    return createFilterFalse(c, path);
  }
  return algebraUtils.copyMetadata(c.AF.createPath(subject, path.predicate, object, graph), path);
}

/**
 * Rewrites a pattern under Θ: the substitution written into it, the re-binding of every variable that
 * took out of it, and a condition for what a pattern cannot state.
 *
 * The three come from one call ({@link AssertionConjunction.intoPattern}) because they are one decision;
 * `substituteInto` and `variableOnlyNames` are the only things a BGP and a property path differ in. The
 * condition goes on the pattern, below the re-binding, and is written against the values the pattern holds
 * rather than against the accesses Θ reads them by: `isIRI(OBJECT(?o))` becomes `isIRI(?o_o)`, a condition
 * over a variable the pattern binds and one an engine can push into the scan.
 * @param c - The transformation context
 * @param assertions - The conjunction to write into the pattern
 * @param namer - Coins the variables a materialised shape needs
 * @param substituteInto - Writes the substitution into the pattern, checking the positions its own kind of
 * pattern can hold
 * @param variableOnlyNames - The variables the pattern may only have a variable written in for
 * @returns the rewritten pattern, its condition and its re-bindings
 */
function rewritePattern(
  c: TransformationContext,
  assertions: AssertionConjunction,
  namer: DerivedVarNamer,
  substituteInto: (substitution: Assertions) => Algebra.Operation,
  variableOnlyNames?: ReadonlySet<string>,
): Algebra.Operation {
  const { substitution, residual, asWritten } = assertions.intoPattern(namer, variableOnlyNames);
  const pattern = substituteInto(substitution);
  // Read against what the pattern now binds, which is what decides `sameTerm(?x, ?x)` for it. Placing the
  // condition below the re-binding rather than above needs no check: a name the substitution re-binds
  // cannot reach the condition at all, every strong member's access having resolved to the value written
  // for it. So it reads what the pattern itself binds, and belongs as deep as that goes.
  const condition = residual.size === 0 ?
    undefined :
    substituteInExpression(c, residual.toExpression(c), asWritten, cpMetaOf(c, pattern).cVars);
  // A conjunct the values decide - `bound(?x)` of a variable the pattern writes, say - leaves nothing to
  // ask. `false` is not the mirror of this and keeps its filter: that is the empty operation, which
  // the prune-empty-operations actor normalises away afterwards.
  const settled = condition === undefined || booleanConstantOf(condition) === true;
  return bindAssertedTerms(c, settled ? pattern : c.AF.createFilter(pattern, condition), substitution);
}

/**
 * Prunes the rows of a VALUES that Θ rules out, and drops the columns what stays can rebuild.
 *
 * **A row is a solution mapping**: it names the term each of its columns holds, and says of the columns it
 * does not carry that they are unbound. So asserting a row into a copy of Θ decides every form at
 * once, and a row Θ survives is a row that satisfies it - which is what sets this apart from the
 * pattern rules, a pattern stating what it can match where a row *is* the answer. Row-level filtering keeps
 * duplicate rows duplicated, so multiplicities are preserved.
 *
 * The clone that costs is taken only for the rows {@link agreesWithPins} could not already rule out.
 * @param c - The transformation context
 * @param values - The VALUES to prune
 * @param assertions - The conjunction to prune it by
 * @returns the pruned VALUES with a re-binding per dropped column, or the empty operation when no row
 * survives
 */
function pruneValues(
  c: TransformationContext,
  values: Algebra.Values,
  assertions: AssertionConjunction,
): Algebra.Operation {
  const substitution = assertions.rebuildingSubstitution();
  // A column stays unless something else carries what it held: the re-binding rebuilds it, or U⟨?x⟩
  // says there is nothing left to hold.
  const isRebuilt = (name: string): boolean =>
    substitution.has(name) || assertions.get(name)?.subType === 'unbound';
  const newBindings: Algebra.Values['bindings'] = [];
  const pins = termPinsOn(assertions, values.variables);
  for (const binding of values.bindings) {
    // TermPinsOn is wayyy cheaper then rowSatisfies
    if (agreesWithPins(pins, binding) && rowSatisfies(assertions, values.variables, binding)) {
      newBindings.push(Object.fromEntries(
        Object.entries(binding).filter(([ name ]) => !isRebuilt(name)),
      ));
    }
  }
  // Zero rows means empty sequence which we write as the empty operation.
  if (newBindings.length === 0) {
    return createFilterFalse(c, values);
  }
  // Zero columns is allowed: `VALUES () { () () () }` - it contributes one empty solution mapping per
  // row. With exactly one row that is the same as the empty BGP.
  const remainingVars = values.variables.filter(variable => !isRebuilt(variable.value));
  const pruned = remainingVars.length === 0 && newBindings.length === 1 ?
    c.AF.createBgp([]) :
    c.AF.createValues(remainingVars, newBindings);
  return bindAssertedTerms(c, pruned, substitution);
}

/** A column of a VALUES and the term Θ pins it to. */
interface ColumnPin {
  /** The name of the column */
  name: string;
  /** The term every value of it equals */
  term: RDF.Term;
}

/**
 * The term each column of a VALUES is pinned to, for the columns Θ pins to one.
 *
 * Taken once per VALUES so that {@link agreesWithPins} can turn away the rows that disagree with a pin
 * without paying for the clone {@link rowSatisfies} takes. The weak form counts: a row binding the column
 * to a term satisfies the `bound` half of `¬bnd(?x) ∨ ?x ≡ c`, which leaves the pin to answer for.
 *
 * Only a *term* pin is read. A group pinned to a shape, or one that is merely equated with another column,
 * is left to the full check - the pre-filter has to be exact about what it turns away, not complete.
 * @param assertions - The conjunction to read the pins off
 * @param variables - The columns of the VALUES
 * @returns the pinned columns and the term each is pinned to
 */
function termPinsOn(
  assertions: AssertionConjunction,
  variables: readonly RDF.Variable[],
): ColumnPin[] {
  const pins: ColumnPin[] = [];
  for (const variable of variables) {
    const assertion = assertions.get(variable.value);
    if (assertion !== undefined && hasTarget(assertion) && !targetIsAccess(assertion.term)) {
      pins.push({ name: variable.value, term: assertion.term });
    }
  }
  return pins;
}

/**
 * Whether a row could satisfy Θ as far as its {@link termPinsOn | term pins} go, which is the cheap half of
 * {@link rowSatisfies}.
 *
 * **Sound because a pin is the same equality either way round.** Asserting the term a row holds onto a group
 * already pinned to a term meets the two pins, and that meet is `term.equals` and nothing else, so a row
 * disagreeing with a pin is a row the full check has to reject - whichever column it reaches first. Nothing
 * a row asserts can move a group off a term pin either: a merge keeps the pin it met, or fails. A row this
 * lets through is still checked in full, so being generous costs only the check it was going to pay for
 * anyway - an unbound column, a column Θ says nothing about, and a shape all go that way.
 * @param pins - The term pins of the columns
 * @param binding - The row to check
 * @returns whether the row agrees with every pin it holds a term for
 */
function agreesWithPins(
  pins: readonly ColumnPin[],
  binding: Algebra.Values['bindings'][number],
): boolean {
  return pins.every(({ name, term }) => {
    const value = binding[name];
    return value === undefined || term.equals(value);
  });
}

/**
 * Whether the solution mapping one row of a VALUES stands for satisfies Θ.
 *
 * Asserted into a copy rather than read against it per variable, which is what makes the rule uniform over
 * the forms. Every column is asserted, the ones Θ says nothing about included, since a column Θ
 * reaches only through the shape of another one is decided by the row that holds it.
 * @param assertions - The conjunction to satisfy
 * @param variables - The columns of the VALUES
 * @param binding - The row to check
 * @returns whether the row satisfies the conjunction
 */
function rowSatisfies(
  assertions: AssertionConjunction,
  variables: readonly RDF.Variable[],
  binding: Algebra.Values['bindings'][number],
): boolean {
  const attempt = assertions.clone();
  return variables.every((variable) => {
    const value = binding[variable.value];
    return value === undefined ?
      attempt.assertUnbound(variable.value) :
      attempt.assertTerm(variable.value, value, true);
  });
}

/**
 * Pushes the assertions through an EXTEND (BIND). Where Θ implies `bound(?x)` for `BIND(e AS ?x)` and can name `e`
 * ({@link asTransferSource}), what it says about `?x` {@link AssertionConjunction.transferred | transfers} onto `e`
 * below.
 * @param c - The transformation context
 * @param extend - The EXTEND the filter sits on
 * @param assertions - The conjunction to place
 * @returns what the traversal should put in its place
 */
function pushIntoExtend(
  c: AssertionFilterContext,
  extend: Algebra.Extend,
  assertions: AssertionConjunction,
): PreOrderMappingReturn {
  const { AF } = c;
  const target = extend.variable.value;
  const expression = extend.expression;
  const assertionOfTarget = assertions.get(target);
  // The expression is evaluated over the input of the EXTEND, wherever this rewrite ends up putting it.
  const { cVars } = cpMetaOf(c, extend.input);
  // A BIND of something Θ can name carries below the EXTEND whatever the target carries above it, so Θ
  // transfers onto it. A source *reading the target* is not one of them: `BIND(?x AS ?x)` binds nothing,
  // the target being unbound below itself, and a construction mentioning it reads a variable that is
  // equally unbound there - so there is nothing down there for Θ to be about.
  const sourceTransfer = asTransferSource(expression);
  const exprWithFollowUp = sourceTransfer === undefined || variablesOfTransferSource(sourceTransfer).has(target) ?
    undefined :
    sourceTransfer;

  // If we know the expression, and we have something to say about the target, and we NEED the target to be bounded:
  //   BIND(:c as ?x) -- :c is a assertableTerm or var; ?x is asserted that it should be bound
  if (exprWithFollowUp !== undefined && assertionOfTarget !== undefined && impliesBound(assertionOfTarget)) {
    const below = assertions.transferred(target, exprWithFollowUp);
    if (below === undefined) {
      // The two terms the target had to be at once, or two cliques pinned to different ones.
      return empty(c, extend);
    }
    // `?z ≡ c` holds below, so binding `?x` straight to `c` is the same as binding it to `?z`; and where
    // the transfer was a clique membership, `?z` is written as the representative it substitutes to.
    return keep(AF.createExtend(
      assertionFilter(c, extend.input, below),
      extend.variable,
      substituteInExpression(c, expression, below.expressionSubstitution(), cVars),
    ));
  }

  // SPARQL spec keeps BINDing an in-scope variable explicitly undefined. We assume it errors,
  // so in `bind(e AS ?x)` ?x is not bound below the EXTEND. It has to leave Θ before descending,
  // or the (FBndII) check at the top of the swap wrongly yields empty.
  const { inside: notAboutTarget, outside: aboutTarget } = assertions.split(name => name !== target);

  if (assertionOfTarget?.subType === 'strong' && !targetIsAccess(assertionOfTarget.term) &&
    isAssertableTerm(assertionOfTarget.term)) {
    // BIND(expr as ?x) -- ?x is strongly asserted and pinned to a assertable term.
    // We know we have a strong target assertion, against a ground term, and a compound expression.
    const term = assertionOfTarget.term;
    // For a compound expression, `sameTerm(e, c)` is a multi-variable condition: it needs the full
    // (FJPush) side condition quantified over vars(e), not the single variable licence this pass uses,
    // so it is left here for a generic filter pushdown.
    // Collected as a filter would be, so that a term generator becomes conditions on string values, or empties
    const collected = collectAssertions(c, sameTermExpression(c, expression, term), extend.input, notAboutTarget);
    if (collected === undefined) {
      return empty(c, extend);
    }
    const below = assertionFilter(c, extend.input, collected.assertions);
    return keep(AF.createExtend(
      collected.residual === undefined ? below : AF.createFilter(below, collected.residual),
      extend.variable,
      AF.createTermExpression(term),
    ));
  }

  // Anything that could not transfer stays here:
  // the weak, bound and unbound forms, and a clique the BIND gives no term to copy into.
  return keep(assertionFilter(
    c,
    AF.createExtend(
      assertionFilter(c, extend.input, notAboutTarget),
      extend.variable,
      substituteInExpression(c, expression, notAboutTarget.expressionSubstitution(), cVars),
    ),
    aboutTarget,
  ));
}

/**
 * Pushes the assertions through a GRAPH or SERVICE, which is transparent rather than a barrier.
 *
 * SPARQL evaluates a GRAPH as a union over the named graphs, each joined with the binding of the graph variable
 * (section 18.5): `Graph(?g,P) == union over (u_i, G_i) of ( [[P]]_{G_i} join {?g -> u_i} )`, and a SERVICE likewise
 * over the endpoints its variable is bound to. An assertion on a variable other than `?g` distributes over that union
 * by (FUPush) and into each join by (FJPush), so it travels into `P` whole. An assertion fixing `?g` to a term selects
 * the single graph or endpoint, which needs both halves put back: `P` gets the assertion in the *weak* form, since it
 * need not bind `?g` itself, and `{?g -> c}` is joined back on so that `?g` does not leave `pVars`.
 * What a SILENT SERVICE takes holds of every solution but the one its failure gives, which binds nothing: one
 * variable that the assertions need bound rules that out above it.
 * @param c - The transformation context
 * @param op - The GRAPH or SERVICE the filter sits on
 * @param assertions - The conjunction to place
 * @returns the operation under what stays above it
 */
function pushIntoNamedOperation(
  c: AssertionFilterContext,
  op: Algebra.Graph | Algebra.Service,
  assertions: AssertionConjunction,
): Algebra.Operation {
  const { AF } = c;
  const nameVar = op.name.termType === 'Variable' ? op.name.value : undefined;
  const boundName = op.type === Algebra.Types.SERVICE && op.silent ?
      [ ...assertions.boundImpliedBy() ].find(name => name !== nameVar) :
    undefined;
  const failureBound = new AssertionConjunction(c);
  if (boundName !== undefined) {
    failureBound.assertBound(boundName);
  }
  const rebuild = (name: RDF.Variable | RDF.NamedNode, inputAssertions: AssertionConjunction): Algebra.Operation =>
    assertionFilter(c, { ...op, name, input: assertionFilter(c, op.input, inputAssertions) }, failureBound);

  // The name is already a single graph or endpoint, so every assertion simply travels into the pattern.
  if (nameVar === undefined) {
    return rebuild(op.name, assertions);
  }
  const assertedName = assertions.get(nameVar);

  if (assertedName?.subType === 'strong' && !targetIsAccess(assertedName.term) &&
    isAssertableTerm(assertedName.term) &&
    // A term outside `?g`'s range has already emptied the plan in `normalisedFor`, so what can still be
    // asserted here is a graph name: a NamedNode, or the BlankNode a dataset may equally name a graph by.
    // Only the first can be written back - an operation is named by a Variable or a NamedNode - so
    // the second falls through to the general path below rather than being treated as an emptiness.
    assertedName.term.termType === 'NamedNode') {
    // Read before the rewrite, which preserves the scope exactly and never shrinks `cVars`.
    const { cVars, vRanges } = cpMetaOf(c, op.input);
    // `?g` travels on into the pattern, in the *weak* form: `P` need not bind it at all, and the join
    // with `{?g ↦ c}` is what would have dropped the solutions binding it to anything else.
    const nameIndependentAssertions = assertions.split(name => name !== nameVar).inside;
    // The split kept back every conjunct reading `?g`, so nothing in there constrains it and the pin lands
    // on a group of its own, which it cannot contradict.
    nameIndependentAssertions.assertTerm(nameVar, assertedName.term, false);
    const selected = rebuild(assertedName.term, nameIndependentAssertions);

    const nameBinding = new Map([[ nameVar, assertedName.term ]]);
    if (cVars.has(nameVar)) {
      // Every solution of `P` binds `?g` - and the weak assertion, promoted to the strong one down there,
      // has already fixed it to `c` - so joining `{?g ↦ c}` back on would change nothing.
      return selected;
    }
    if (vRanges.has(nameVar)) {
      // `P` has `?g` in scope without binding it certainly, so the join has to stay one: an EXTEND raises an
      // error on a variable in scope, also if it is never bound. A single row binding `?g` to `c` *is* `{?g ↦ c}`.
      // This JOIN is required because we DO NOT CHANGE pVars/ cVars.
      // TODO(future): we could provide a transformation that recognizes a BIND/VALUES join with a cVar join
      return AF.createJoin([ selected, bindAssertedTerms(c, AF.createBgp([]), nameBinding) ], false);
    }
    // `P` does not have `?g` in scope, so the join only ever adds the binding, which is what an EXTEND does.
    return bindAssertedTerms(c, selected, nameBinding);
  }

  // Only a term that can *name* a graph or endpoint in the algebra selects one. Everything else - nothing asserted, a
  // clique over `?g`, or a BlankNode graph name - travels into the pattern except for what mentions `?g`,
  // which stays above.
  //
  // The pattern is the one target, licensed for every variable but `?g` and *connecting* what it takes:
  // a condition not mentioning `?g` moves through `⋃ᵢ (⟦P⟧_uᵢ ⋈ {?g ↦ uᵢ})` untouched, so it still holds
  // of every solution up here. It may bind `?g` whatever it is told, the GRAPH binding it in every
  // solution, so a conjunct about `?g` stays - and a group is split by its *edges*, so the sub-group over
  // the readings that do not go through `?g` goes down whole even when its representative is `?g`:
  // `?g ≡ ?s ≡ ?t` pushes `?s ≡ ?t` and keeps one edge back to `?g` here, which is what spans the group again.
  const placed = placeOverTargets(assertions, [{
    licensed: name => name !== nameVar,
    admitsWeakened: name => name !== nameVar,
    mayBind: () => true,
    connects: true,
  }]);
  return assertionFilter(
    c,
    rebuild(op.name, AssertionConjunction.of(c, placed.intoTarget[0])),
    AssertionConjunction.of(c, placed.kept),
  );
}

/**
 * Pushes the assertions into the operands of a JOIN that are licensed for them ({@link isLicensed}). Any other operand
 * that may bind `?x` takes the weakened form, and what has no weak form stays on top.
 * @param c - The transformation context
 * @param join - The JOIN the filter sits on
 * @param assertions - The conjunction to place
 * @returns what the traversal should put in its place
 */
function pushIntoJoin(
  c: AssertionFilterContext,
  join: Algebra.Join,
  assertions: AssertionConjunction,
): PreOrderMappingReturn {
  const merged = mergeBGPsOfJoin(c, join);
  if (merged !== undefined) {
    // A different operation now, so the conjunction is handed back rather than placed against the one
    // the licences were about to be read off.
    return { newValue: assertionFilter(c, merged, assertions), reTransform: true };
  }

  // Read before any rewriting: every rewrite preserves pVars and never shrinks cVars, so these licences
  // stay valid while the operands are rewritten.
  const operands = join.input.map(operand => cpMetaOf(c, operand));
  // An operand takes what it is licensed for; it takes the weakened form of anything else it can bind, which the join
  // consumes; and it *connects* what it takes, join compatibility being what enforces an equality between two accesses
  // it binds on the output.
  const placed = placeOverTargets(assertions, operands.map((operand, index) => ({
    licensed: name => isLicensed(c, join, index, name),
    admitsWeakened: name => operand.vRanges.canBind(name) && !readsServiceName(join.input[index], name),
    mayBind: name => operand.vRanges.canBind(name),
    connects: true,
  })));

  return keep(assertionFilter(
    c,
    c.AF.createJoin(join.input.map((operand, index) =>
      assertionFilter(c, operand, AssertionConjunction.of(c, placed.intoTarget[index]))), false),
    AssertionConjunction.of(c, placed.kept),
  ));
}

/**
 * Merges the BGP operands of a join into one, since an edge needs a single operand binding both of its
 * accesses and so what the operands are is part of the licence.
 * @param c - The transformation context
 * @param join - The join to merge
 * @returns the merged join, or `undefined` when fewer than two operands are BGPs
 */
function mergeBGPsOfJoin(c: TransformationContext, join: Algebra.Join): Algebra.Operation | undefined {
  // An index into `notBgps`: how many non-BGP operands the first BGP was preceded by, so the merged BGP
  // goes back where the first of them stood and the operand order the join had is kept.
  let insertionPoint = -1;
  const bgps: Algebra.Bgp[] = [];
  const notBgps: Algebra.Operation[] = [];
  for (const branch of join.input) {
    if (branch.type === 'bgp') {
      bgps.push(branch);
      if (insertionPoint === -1) {
        insertionPoint = notBgps.length;
      }
    } else {
      notBgps.push(branch);
    }
  }
  if (bgps.length < 2) {
    return undefined;
  }
  const merged = c.AF.createBgp(bgps.flatMap(bgp => bgp.patterns));
  if (notBgps.length === 0) {
    return merged;
  }
  return c.AF.createJoin([ ...notBgps.slice(0, insertionPoint), merged, ...notBgps.slice(insertionPoint) ], true);
}

/**
 * Pushes the assertions into a LEFT JOIN (OPTIONAL).
 *
 * The structural win comes first: `?x not in pVars(A1)` makes `σ_{?x=c}(A1 leftjoin A2)` a plain
 * `A1 join σ_{?x=c}(A2)`, since what the assertion rules out is precisely the solutions the anti-join
 * half produces. Only the forms implying `bound(?x)` trigger it, a clique through the B⟨?x⟩ it entails of
 * every member. Otherwise (FLPush) sends the licensed assertions into `A1`, and `?x in cVars(A1) and
 * cVars(A2)` additionally licenses replicating into `A2`. Only the left takes a weakened form: if `A1`
 * leaves `?x` unbound and `A2` binds it elsewhere, pruning `A2` would let the unmatched mapping through the
 * anti-join half instead.
 * @param c - The transformation context
 * @param leftJoin - The LEFT JOIN the filter sits on
 * @param assertions - The conjunction to place
 * @returns what the traversal should put in its place
 */
function pushIntoLeftJoin(
  c: AssertionFilterContext,
  leftJoin: Algebra.LeftJoin,
  assertions: AssertionConjunction,
): PreOrderMappingReturn {
  const { AF } = c;
  const [ left, right ] = leftJoin.input;
  const leftVars = cpMetaOf(c, left);

  if ([ ...assertions.boundImpliedBy() ].some(name => leftVars.vRanges.neverBinds(name))) {
    // Our filter asserts that one of variables ONLY appearing on RHS is bound, thus, the LeftJoin becomes Join.
    const joined = AF.createJoin([ left, right ], true);
    const rebuilt = leftJoin.expression === undefined ? joined : AF.createFilter(joined, leftJoin.expression);
    return { newValue: assertionFilter(c, rebuilt, assertions), reTransform: true };
  }

  const rightVars = cpMetaOf(c, right);
  // (FLPush) on the left, and `?x ∈ cVars(A₁) ∩ cVars(A₂)` on the right - which implies the left's
  // licence, so the replication only ever happens beside a push the LHS already took.
  //
  // Only the left takes a weakened form, and only the left *connects* what it takes: the RHS push is a
  // replication of what the LHS enforces, and the anti-join half enforces nothing between the sides.
  // The right may still *bind* what it was not told, which is what keeps a weak conjunct above the left
  // join where a join consumes it.
  const placed = placeOverTargets(assertions, [
    {
      licensed: name => isLicensed(c, leftJoin, 0, name),
      admitsWeakened: name => leftVars.vRanges.canBind(name),
      mayBind: name => leftVars.vRanges.canBind(name),
      connects: true,
    },
    {
      licensed: name => leftVars.cVars.has(name) && rightVars.cVars.has(name),
      admitsWeakened: () => false,
      mayBind: name => rightVars.vRanges.canBind(name),
      connects: false,
    },
  ]);
  const [ intoLeft, intoRight ] = placed.intoTarget;
  const kept = placed.kept;

  const leftAssertions = AssertionConjunction.of(c, intoLeft);
  // Every candidate μ₁ binds the variables strongly asserted in intoLeft to their term once those are
  // pushed into A₁, so substituting them into the left join condition is sound.
  // The condition is only ever evaluated on a merged `μ₁ ∪ μ₂` - the anti-join half keeps a `μ₁` exactly
  // when no compatible `μ₂` satisfies it - so both sides are bound wherever it is asked anything.
  const expression = leftJoin.expression === undefined ?
    undefined :
    substituteInExpression(
      c,
      leftJoin.expression,
      leftAssertions.expressionSubstitution(),
      unionSets([ leftVars.cVars, rightVars.cVars ]),
    );
  // TODO: the substitution in the filter might reveal more information that we could use!
  return keep(assertionFilter(
    c,
    AF.createLeftJoin(
      assertionFilter(c, left, leftAssertions),
      assertionFilter(c, right, AssertionConjunction.of(c, intoRight)),
      expression,
    ),
    AssertionConjunction.of(c, kept),
  ));
}

/**
 * Asserts on each input of a join, OPTIONAL or MINUS, in the weak form, the terms its join partners bind a key to.
 * @param c - The context of the pass
 * @param op - The operation
 * @returns the operation with its inputs under those assertions, the same object if there are none
 */
function shareJoinKeys(c: BranchBindingsContext, op: Algebra.Operation): Algebra.Operation {
  if (op.type !== Algebra.Types.JOIN && op.type !== Algebra.Types.LEFT_JOIN && op.type !== Algebra.Types.MINUS) {
    return op;
  }
  const partnersOfInputs = getPartnersOfInputs(c, op);
  return withInputs(op, op.input.map((input, index) => assertConstants(c, input, partnersOfInputs[index])));
}

/**
 * Asserts on an operand, in the weak form, the terms that its join partners bind the keys to that the pushdown writes
 * into it, unless it binds them to those terms itself.
 * @param c - The context of the pass
 * @param operand - The operand
 * @param partners - Its join partners
 * @returns the operand under the assertion filter, or the operand itself if there is nothing to assert
 */
function assertConstants(
  c: BranchBindingsContext,
  operand: Algebra.Operation,
  partners: JoinPartner[],
): Algebra.Operation {
  const constants = getConstantBindings(partners);
  if (constants.length === 0) {
    return operand;
  }
  const own = new Map(getConstantBindings(toJoinPartners(c, operand)));
  const assertions = new AssertionConjunction(c);
  for (const [ name, term ] of constants) {
    if (!own.get(name)?.equals(term) && writesAssertedTerm(c, operand, name) && !readsServiceName(operand, name)) {
      // Never a contradiction: weak assertions of two terms come to the key being unbound
      assertions.assertTerm(name, term, false);
    }
  }
  return assertionFilter(c, operand, assertions);
}

/**
 * Whether an operation holds a SERVICE that a variable names, which only the join with what binds the variable may
 * evaluate: a filter on it would block that join, and a term in its place would skip the check on variable targets.
 * @param operation - The operation
 * @param name - The name of the variable, or `undefined` for any variable
 * @returns whether it holds one
 */
function readsServiceName(operation: Algebra.Operation, name?: string): boolean {
  return (operation.type === Algebra.Types.SERVICE && operation.name.termType === 'Variable' &&
    (name === undefined || operation.name.value === name)) ||
    algebraUtils.getSubOperations(operation).some(input => readsServiceName(<Algebra.Operation> input, name));
}

/**
 * Whether the pushdown writes a term asserted of a variable into a pattern, VALUES or BIND of an operation that binds
 * it, or brings it to a mapping source, in some branch, crossing what {@link swapWith} crosses.
 * @param c - The transformation context
 * @param operation - The operation the assertion is pushed into
 * @param name - The name of the variable
 * @returns whether the term gets there
 */
function writesAssertedTerm(c: TransformationContext, operation: Algebra.Operation, name: string): boolean {
  const { cVars, vRanges } = cpMetaOf(c, operation);
  if (!vRanges.canBind(name)) {
    return false;
  }
  switch (operation.type) {
    case Algebra.Types.BGP:
    case Algebra.Types.PATTERN:
    case Algebra.Types.VALUES:
      return true;
    case Algebra.Types.PATH:
      return !getZeroLengthEnds(operation).has(name);
    case Algebra.Types.EXTEND: {
      if (operation.variable.value !== name) {
        return writesAssertedTerm(c, operation.input, name);
      }
      // Only the strong form crosses a BIND, onto the variables of what it transfers to ({@link pushIntoExtend})
      const source = asTransferSource(operation.expression);
      const sourceVariables = source === undefined ? [] : [ ...variablesOfTransferSource(source) ];
      return cVars.has(name) && (sourceVariables.length === 0 ||
        sourceVariables.some(variable => writesAssertedTerm(c, operation.input, variable)));
    }
    case Algebra.Types.GRAPH:
      return operation.name.equals(DF.variable(name)) || writesAssertedTerm(c, operation.input, name);
    case Algebra.Types.GROUP:
      return operation.variables.some(variable => variable.value === name) &&
        writesAssertedTerm(c, operation.input, name);
    case Algebra.Types.LEFT_JOIN: {
      const [ left, right ] = operation.input;
      const rightMeta = cpMetaOf(c, right);
      // Unless the left side certainly binds the key, a right side that may bind it keeps the weak form above both
      if (!cVars.has(name)) {
        return !rightMeta.vRanges.canBind(name) && writesAssertedTerm(c, left, name);
      }
      return writesAssertedTerm(c, left, name) || (rightMeta.cVars.has(name) && writesAssertedTerm(c, right, name));
    }
    case Algebra.Types.MINUS: {
      // The right side takes the weak form of what the left side asserts strongly
      const [ left, right ] = operation.input;
      return writesAssertedTerm(c, left, name) || (cVars.has(name) && writesAssertedTerm(c, right, name));
    }
    case Algebra.Types.UNION:
    case Algebra.Types.JOIN:
    case Algebra.Types.FILTER:
    case Algebra.Types.PROJECT:
    case Algebra.Types.DISTINCT:
    case Algebra.Types.REDUCED:
    case Algebra.Types.ORDER_BY:
    case Algebra.Types.SERVICE:
      return getInputs(operation).some(input => writesAssertedTerm(c, input, name));
    // A SLICE or another barrier keeps the assertion above it
    default:
      return isMappingSource(operation);
  }
}

/**
 * One place a conjunction can be pushed into: an operand of a join, a side of a left join, the pattern of a
 * GRAPH. Four questions, which is the whole of what those rules differ in.
 */
interface PushTarget {
  /**
   * (FJPush)'s side condition read per variable - `?x in cVars(A_i) or no other operand ever binds ?x` - or
   * whatever the operation's own version of it is. Under it the value `?x` takes in a solution of the
   * operation is the one this target gave it.
   */
  licensed: (name: string) => boolean;
  /** Whether a conjunct this target is not licensed for may still enter it in the weakened form. */
  admitsWeakened: (name: string) => boolean;
  /**
   * Whether a solution of this target can bind the variable, and so can be what violates a conjunct it was
   * not given. A target that never binds `?x` needs no copy of one about `?x`.
   */
  mayBind: (name: string) => boolean;
  /**
   * Whether what this target takes it also *enforces* on the output, so that it need not be restated above
   * the operation. False for the right hand side of a left join, whose anti-join half keeps a mapping that
   * nothing matched.
   */
  connects: boolean;
}

/**
 * Places a conjunction over the targets of a join, left join or GRAPH: each takes what it is licensed for, and the
 * weakened form of what it may only bind. A group is split by its edges ({@link splitClique}), its term types going
 * to every reading.
 * @param assertions - The conjunction to place
 * @param targets - The places it can go
 * @returns the conjuncts per target, and what has to be restated above the operation
 */
function placeOverTargets(assertions: AssertionConjunction, targets: PushTarget[]): {
  intoTarget: AssertionConjunct[][];
  kept: AssertionConjunct[];
} {
  const intoTarget: AssertionConjunct[][] = targets.map(() => []);
  const kept: AssertionConjunct[] = [];
  const { unaryConjuncts, equatedGroups } = assertions.unaryConjunctsAndEquatedGroups();
  for (const conjunct of unaryConjuncts) {
    if (placeConjunct(conjunct, targets, intoTarget)) {
      kept.push(conjunct);
    }
  }
  for (const group of equatedGroups) {
    const licensedPerTarget = targets.map(target => group.readings.filter(reading => target.licensed(reading.name)));
    const placed = splitClique(group.readings, licensedPerTarget, targets.map(target => target.connects));
    for (const [ index, pushed ] of placed.intoTarget.entries()) {
      intoTarget[index].push(...pushed);
    }
    kept.push(...placed.kept, ...placeTermTypesOfGroup(group, licensedPerTarget, targets, intoTarget));
  }
  return { intoTarget, kept };
}

/**
 * Places the term types of a group over the targets of an operation: strongly on one licensed reading per target,
 * whose edges carry them to the rest, and weakly on each reading a target may bind unlicensed.
 * @param group - The group to place the term types of
 * @param licensedPerTarget - Per target, the readings it is licensed for
 * @param targets - The places they can go
 * @param intoTarget - The conjuncts per target, which this adds to
 * @returns the term types of the representative, unless a connecting target already enforces them
 */
function placeTermTypesOfGroup(
  group: EquatedGroup,
  licensedPerTarget: readonly Access[][],
  targets: PushTarget[],
  intoTarget: AssertionConjunct[][],
): AssertionConjunct[] {
  if (group.range === undefined) {
    return [];
  }
  const strongly = assertTermType(group.range);
  const weakly = assertTermType(group.range, false);
  let enforced = false;
  for (const [ index, target ] of targets.entries()) {
    const [ licensed ] = licensedPerTarget[index];
    if (licensed !== undefined) {
      intoTarget[index].push({ access: licensed, assertion: strongly });
      enforced ||= target.connects;
    }
    for (const reading of group.readings) {
      if (!target.licensed(reading.name) && target.admitsWeakened(reading.name)) {
        intoTarget[index].push({ access: reading, assertion: weakly });
      }
    }
  }
  return enforced ? [] : [{ access: group.readings[0], assertion: strongly }];
}

/**
 * Places one conjunct about a single access over the targets of an operation. One implying `bound(?x)` is discharged
 * by a connecting target taking it, any other by every target that may bind `?x` taking it.
 * @param conjunct - The conjunct to place
 * @param targets - The places it can go
 * @param intoTarget - The conjuncts per target, which this adds to
 * @returns whether it still has to be stated above the operation
 */
function placeConjunct(conjunct: AssertionConjunct, targets: PushTarget[], intoTarget: AssertionConjunct[][]): boolean {
  const [ name ] = variablesReadByConjunct(conjunct);
  const impliesItIsBound = impliesBound(conjunct.assertion);
  const weakened = asWeakenedConjunct(conjunct);
  let enforced = false;
  let toldEveryBinder = true;
  for (const [ index, target ] of targets.entries()) {
    if (impliesItIsBound && target.licensed(name)) {
      intoTarget[index].push(conjunct);
      enforced ||= target.connects;
    } else if (weakened !== undefined && target.admitsWeakened(name)) {
      intoTarget[index].push(weakened);
    } else {
      toldEveryBinder &&= !target.mayBind(name);
    }
  }
  return !(impliesItIsBound ? enforced : toldEveryBinder);
}

/**
 * Places one {@link AssertionConjunction.equatedGroups | group} over the targets of a join-like operation, splitting
 * its edges rather than its readings: each target takes the edges between the readings it is licensed for. The edges
 * joining what the targets leave apart stay on top.
 * @param readings - The ways of reading the group, its representative first
 * @param licensedPer - Per target, the readings it is licensed for
 * @param connects - Per target, whether it enforces the equalities its sub-group states on the output
 * @returns the conjuncts per target, and the edges that have to stay above the operation
 */
function splitClique(readings: readonly Access[], licensedPer: Access[][], connects: boolean[]): {
  intoTarget: AssertionConjunct[][];
  kept: AssertionConjunct[];
} {
  const edgesPerBranch = licensedPer.map(licensed => cliqueStar(licensed));
  const intoTarget: AssertionConjunct[][] = licensedPer.map((licensed, index) => edgesPerBranch[index].length > 0 ?
    edgesPerBranch[index].map(([ representative, hub ]) => unification(representative, hub)) :
    // Licensed for one reading at most, a target learns what taking it entails, the equality it was part of
    // being unable to travel (S6).
    licensed.map(reading => entailedByReading(reading)));

  // Union-find over the readings, joined by every sub-group that both went somewhere and holds above.
  const spanningTree = new Map(readings.map(reading => [ accessId(reading), accessId(reading) ]));

  function rootOf(reading: Access): string {
    let root = accessId(reading);
    while (spanningTree.get(root) !== root) {
      root = spanningTree.get(root)!;
    }
    return root;
  }

  for (const [ branchIdx, edges ] of edgesPerBranch.entries()) {
    if (connects[branchIdx]) {
      for (const [ reading, representative ] of edges) {
        spanningTree.set(rootOf(reading), rootOf(representative));
      }
    }
  }

  // One edge from every component that is not the representative's back to the representative: together with the
  // sub-groups that were placed, that spans the group again.
  const representative = readings[0];
  const kept: AssertionConjunct[] = [];
  const spanned = new Set([ rootOf(representative) ]);
  for (const reading of readings) {
    const root = rootOf(reading);
    if (!spanned.has(root)) {
      spanned.add(root);
      kept.push(unification(reading, representative));
    }
  }
  return { intoTarget, kept };
}

/**
 * The spanning star of a group: every reading but the first, paired against that first one.
 * @param readings - The readings to span
 * @returns the edges, empty for fewer than two readings, which is exactly when there is nothing to equate
 */
function cliqueStar(readings: Access[]): [ Access, Access ][] {
  const sorted = [ ...readings ].sort(compareAccesses);
  return sorted.slice(1).map(reading => [ reading, sorted[0] ]);
}

/**
 * The conjunct A⟨a ≡ representative⟩: one edge of a group.
 * @param reading - The reading to equate
 * @param representative - The reading it is equated to
 * @returns the edge
 */
function unification(reading: Access, representative: Access): AssertionConjunct {
  return { access: reading, assertion: assertStrong(representative) };
}

/**
 * The assertions of Θ that may enter the right-hand side of a MINUS: the weakened forms of what it holds strongly about
 * a single access, a group's term types included for each of its readings. Only strong ones qualify, the argument
 * needing every surviving left-hand mapping to bind `?x`.
 * @param assertions - The conjunction to filter
 * @returns what may be asserted on the right hand side
 */
function admissibleOnMinusRhs(assertions: AssertionConjunction): AssertionConjunction {
  const { unaryConjuncts, equatedGroups } = assertions.unaryConjunctsAndEquatedGroups();
  return AssertionConjunction.of(assertions, [
    ...unaryConjuncts,
    ...equatedGroups.flatMap(group => termTypesOfReadings(group)),
  ]
    .filter(({ assertion }) => impliesBound(assertion))
    .map(conjunct => asWeakenedConjunct(conjunct))
    .filter(conjunct => conjunct !== undefined));
}

/**
 * Lets a join, OPTIONAL or MINUS that a rule hands to the traversal to descend into share its keys first, as the
 * traversal only maps what it is handed back.
 * @param c - The context of the pass
 * @param instruction - What the rule returned
 * @returns the traversal's instruction
 */
function descendSharingJoinKeys(c: BranchBindingsContext, instruction: PreOrderMappingReturn): PreOrderMappingReturn {
  if (instruction.reTransform === true || instruction.continue === false) {
    return instruction;
  }
  const newValue = shareJoinKeys(c, <Algebra.Operation> instruction.newValue);
  return newValue === instruction.newValue ? instruction : { ...instruction, newValue };
}

/**
 * Hands a value to the traversal, which descends into it.
 * @param newValue - What to put in place of the operation
 * @returns the traversal's instruction
 */
function keep(newValue: Algebra.Operation): PreOrderMappingReturn {
  return { newValue };
}

/**
 * Replaces an operation the assertions rule out by the empty solution multiset, and stops the traversal
 * from descending into what it replaced - nothing under it can contribute anything.
 * @param c - The transformation context
 * @param replaced - The operation being replaced
 * @returns the traversal's instruction
 */
function empty(c: TransformationContext, replaced: Algebra.Operation): PreOrderMappingReturn {
  return { newValue: createFilterFalse(c, replaced), continue: false };
}

/**
 * Re-binds the variables the assertions substituted away, so that the rewrite preserves `pVars` and `cVars`
 * exactly. This EXTEND is mandatory: dropping it breaks the invariant, and breaks `SELECT *`.
 * @param c - The transformation context
 * @param op - The operation the substitution was written into
 * @param assertions - The substitution that was written in
 * @returns the operation with one EXTEND per substituted variable
 */
function bindAssertedTerms(
  c: TransformationContext,
  op: Algebra.Operation,
  assertions: Assertions,
): Algebra.Operation {
  let result = op;
  for (const [ name, term ] of assertions) {
    result = c.AF.createExtend(result, DF.variable(name), c.AF.createTermExpression(term));
  }
  return result;
}

/**
 * The assertion filter over `op`, registering the conjunction it stands for with the pass so that the
 * traversal does not have to read it back out of the condition it builds.
 * @param c - The context of the pass
 * @param op - The operation to filter
 * @param assertions - The conjunction the filter carries
 * @returns the filter, or `op` itself when the conjunction says nothing
 */
function assertionFilter(
  c: AssertionFilterContext,
  op: Algebra.Operation,
  assertions: AssertionConjunction,
): Algebra.Operation {
  if (assertions.size === 0) {
    return op;
  }
  const filter = c.AF.createFilter(op, assertions.toExpression(c));
  c.assertionFilters.set(filter, { assertions, residual: undefined, contradictory: false });
  return filter;
}
