import { algebraUtils } from '@comunica/utils-algebra';
import type {
  ChainBind,
  CPMeta,
  PeeledChain,
  TransformationContext,
} from '@comunica/utils-mapping';
import {
  asksBoundOfVariable,
  collectVariableNames,
  constructedTermOf,
  containsExistenceExpression,
  cpMetaOf,
  expressionsEqual,
  isStableExpression,
  leaveExistencePatterns,
  peelExtends,
  querySolutionModifiersOf,
  replantExtends,
  rewriteInExistenceScopes,
  substituteTermInExpression,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';

/**
 * @fileoverview Floats every BIND as high as the plan allows, and deletes the ones nothing above reads.
 *
 * Every rewrite swaps a bind `?x := e` on input `A` of an operation with that operation, which keeps the solutions,
 * `pVars` and `cVars` of that operation. With `V` the variables `e` reads and `B` the other inputs:
 * - (C1) no capture: `?x` is out of scope in every `B` whose scope reaches above the operation, unless it carries an
 *   identical bind, and the operation does not bind `?x` itself;
 * - (C2) same inputs: every `?y ∈ V` is certainly bound in `A` or bound by no `B`, which holds for a ground `e`;
 * - (C3) readers: what the operation reads does not read `?x`, or gets `e` written in its place.
 * A bind is deleted at a PROJECT or GROUP that discards its variable, which keeps the solutions as an EXTEND is total.
 * Nothing rises into the solution modifiers of the query, nor out of a SERVICE or an EXISTS.
 */

/** What a bind does with the operation it stands under. */
type Disposition =
  /** Stays where it is, below the operation. */
  'stay' |
  /** Rises above the operation. */
  'rise' |
  /** Rises with identical binds of other inputs, one of which is written out. */
  'absorb' |
  /** Is deleted, as the operation discards its variable. */
  'drop';

/** One bind of one input of an operation, with what the rules read about it. */
interface FloatingBind {
  bind: ChainBind;
  /** The index of the input whose chain it came from. */
  inputIndex: number;
  /** Its position in that chain, in evaluation order. */
  chainPosition: number;
  /** Whether `e` is stable and its input does not bind `?x`, so it does the same wherever it is evaluated. */
  bindIsStable: boolean;
  /** The term `e` constructs, which costs nothing to evaluate again, or undefined if `e` computes something. */
  constructedTerm: RDF.Term | undefined;
  /** Whether every solution of the bind binds `?x`. */
  bindsCertainly: boolean;
  /** What holds where the bind is evaluated, below the binds above it in its chain. */
  scopeBelowBind: CPMeta;
  disposition: Disposition;
  /** The binds that leave together with this one, this one included. */
  mustLeaveWith: FloatingBind[];
}

/** The inputs of an operation, each split into the EXTEND chain on top and the core below. */
interface PeeledInputs {
  chains: PeeledChain[];
  /** The binds of each input, in evaluation order. */
  bindsPerInput: FloatingBind[][];
  /** Every bind, by input and then in evaluation order, which is the order risers are written in. */
  allBinds: FloatingBind[];
}

/**
 * Float every BIND of an operation as high as the plan allows, and delete the ones nothing above reads.
 * @param c The context to transform in.
 * @param operation The operation.
 * @return The operation with its binds floated.
 */
export function pullUpExtends<T extends Algebra.Operation>(c: TransformationContext, operation: T): T {
  return rewriteInExistenceScopes(c, operation, (context, input) =>
    floatBinds(context, querySolutionModifiersOf(context, input), input));
}

/**
 * Float the binds of an operation outside its EXISTS patterns, in one post-order traversal.
 * @param c The context to transform in.
 * @param sealed The solution modifiers of the query, which no bind rises into.
 * @param operation The operation.
 * @return The operation with its binds floated.
 */
function floatBinds(
  c: TransformationContext,
  sealed: Set<Algebra.Operation>,
  operation: Algebra.Operation,
): Algebra.Operation {
  // An EXTEND has no callback, as a chain is decided by the operation above it; an operation without one is a barrier.
  return <Algebra.Operation> algebraUtils.mapOperation(operation, {
    [Algebra.Types.FILTER]: { transform: filter => floatThroughFilter(c, <Algebra.Filter> filter) },
    [Algebra.Types.PROJECT]: {
      transform: (project, original) =>
        floatThroughProject(c, <Algebra.Project> project, sealed.has(<Algebra.Operation> original)),
    },
    [Algebra.Types.GROUP]: { transform: group => floatThroughGroup(c, <Algebra.Group> group) },
    [Algebra.Types.ORDER_BY]: { transform: orderBy => floatThroughOrderBy(c, <Algebra.OrderBy> orderBy) },
    [Algebra.Types.GRAPH]: { transform: graph => floatThroughGraph(c, <Algebra.Graph> graph) },
    [Algebra.Types.JOIN]: { transform: join => floatThroughJoin(c, <Algebra.Join> join) },
    [Algebra.Types.LEFT_JOIN]: { transform: leftJoin => floatThroughLeftJoin(c, <Algebra.LeftJoin> leftJoin) },
    [Algebra.Types.MINUS]: { transform: minus => floatThroughMinus(c, <Algebra.Minus> minus) },
    [Algebra.Types.UNION]: { transform: union => floatThroughUnion(c, <Algebra.Union> union) },
    [Algebra.Types.DISTINCT]: {
      transform: (distinct, original) => floatThroughSolutionPreservingOperation(
        c,
        <Algebra.Distinct> distinct,
        sealed.has(<Algebra.Operation> original),
        input => c.AF.createDistinct(input),
      ),
    },
    [Algebra.Types.REDUCED]: {
      transform: (reduced, original) => floatThroughSolutionPreservingOperation(
        c,
        <Algebra.Reduced> reduced,
        sealed.has(<Algebra.Operation> original),
        input => c.AF.createReduced(input),
      ),
    },
    [Algebra.Types.SLICE]: {
      transform: (slice, original) => floatThroughSolutionPreservingOperation(
        c,
        <Algebra.Slice> slice,
        sealed.has(<Algebra.Operation> original),
        input => c.AF.createSlice(input, slice.start, slice.length),
      ),
    },
    [Algebra.Types.FROM]: {
      transform: (from, original) => floatThroughSolutionPreservingOperation(
        c,
        <Algebra.From> from,
        sealed.has(<Algebra.Operation> original),
        input => c.AF.createFrom(input, from.default, from.named),
      ),
    },
    [Algebra.Types.EXPRESSION]: leaveExistencePatterns,
  });
}

/**
 * Peel the inputs of an operation, and read per bind what the rules ask about it.
 * @param c The context to transform in.
 * @param inputs The inputs, before any rewriting.
 * @return The peeled inputs, with every bind staying.
 */
function peelInputs(c: TransformationContext, inputs: readonly Algebra.Operation[]): PeeledInputs {
  const chains = inputs.map(input => peelExtends(c, input));
  const bindsPerInput = chains.map((chain, inputIndex) => chain.binds.map((bind, chainPosition) => {
    const scopeBelowBind = cpMetaOf(c, bind.extendNode.input);
    const floatingBind: FloatingBind = {
      bind,
      inputIndex,
      chainPosition,
      bindIsStable: isStableExpression(c, bind.expression) && !scopeBelowBind.vRanges.has(bind.variable.value),
      constructedTerm: constructedTermOf(bind.expression),
      bindsCertainly: cpMetaOf(c, bind.extendNode).cVars.has(bind.variable.value),
      scopeBelowBind,
      disposition: 'stay',
      mustLeaveWith: [],
    };
    floatingBind.mustLeaveWith = [ floatingBind ];
    return floatingBind;
  }));
  return { chains, bindsPerInput, allBinds: bindsPerInput.flat() };
}

/**
 * Keep the binds that may not leave until no bind changes, as keeping one can keep others that read it.
 * This terminates, as a bind only ever moves from leaving to staying.
 * @param c The context to transform in.
 * @param peeled The binds, with their first disposition.
 * @param stillAllowed Whether the operation still lets a bind leave, which only changes for one with readers.
 */
function settleDispositions(
  c: TransformationContext,
  peeled: PeeledInputs,
  stillAllowed: (floatingBind: FloatingBind) => boolean,
): void {
  let changed = true;
  while (changed) {
    changed = false;
    for (const floatingBind of peeled.allBinds) {
      if (floatingBind.disposition !== 'stay' &&
        (!stillAllowed(floatingBind) || !chainOrderAllows(c, peeled, floatingBind))) {
        // Identical binds leave together or not at all.
        for (const member of floatingBind.mustLeaveWith) {
          member.disposition = 'stay';
        }
        changed = true;
      }
    }
  }
}

/**
 * Check if the binds that stay above a bind in its chain let it leave.
 * @param c The context to transform in.
 * @param peeled The binds of the operation.
 * @param floatingBind The bind that leaves.
 * @return If it reads none of them, and each of them that reads it admits `e` in its place.
 */
function chainOrderAllows(c: TransformationContext, peeled: PeeledInputs, floatingBind: FloatingBind): boolean {
  return peeled.bindsPerInput[floatingBind.inputIndex].every(bindAbove =>
    bindAbove.chainPosition <= floatingBind.chainPosition ||
    bindAbove.disposition !== 'stay' ||
    (!floatingBind.bind.reads.has(bindAbove.bind.variable.value) &&
      readerAdmitsSubstitution(c, peeled, bindAbove.bind.expression, floatingBind)));
}

/**
 * Check if `e` of a bind may be written into a reader in place of `?x`.
 * Where `e` errors, `?x` is unbound and the reader raises the same type error, which SPARQL does not tell apart.
 * @param c The context to transform in.
 * @param peeled The binds of the operation.
 * @param reader The expression that may read `?x`.
 * @param floatingBind The bind that passes it.
 * @return If the reader does not read `?x`, or admits the term the bind constructs in its place.
 */
function readerAdmitsSubstitution(
  c: TransformationContext,
  peeled: PeeledInputs,
  reader: Algebra.Expression,
  floatingBind: FloatingBind,
): boolean {
  const variableName = floatingBind.bind.variable.value;
  if (!collectVariableNames(c.astTransformer, reader).has(variableName)) {
    return true;
  }
  // Only a constructed term is written in, as anything else would be evaluated again, and never into an EXISTS,
  // whose pattern reads an unbound `?x` as a variable that matches anything.
  if (floatingBind.constructedTerm === undefined || containsExistenceExpression(reader)) {
    return false;
  }
  // `bound(?x)` takes a variable, so it is only replaced, by true, for a certain bind.
  if (!floatingBind.bindsCertainly && asksBoundOfVariable(reader, variableName)) {
    return false;
  }
  // The term may not read a bind below it that leaves too, as that is unbound where the reader stays.
  return !peeled.bindsPerInput[floatingBind.inputIndex].some(bindBelow =>
    bindBelow.chainPosition < floatingBind.chainPosition &&
    bindBelow.disposition !== 'stay' &&
    floatingBind.bind.reads.has(bindBelow.bind.variable.value));
}

/**
 * Check if every reader of an operation admits a bind, see {@link readerAdmitsSubstitution}.
 * @param c The context to transform in.
 * @param peeled The binds of the operation.
 * @param readers The expressions of the operation.
 * @param floatingBind The bind that passes them.
 * @return If all of them admit it.
 */
function readersAdmitSubstitution(
  c: TransformationContext,
  peeled: PeeledInputs,
  readers: readonly Algebra.Expression[],
  floatingBind: FloatingBind,
): boolean {
  return readers.every(reader => readerAdmitsSubstitution(c, peeled, reader, floatingBind));
}

/**
 * Write the term of every bind that left from below a reader into it.
 * @param c The context to transform in.
 * @param expression The reader.
 * @param departedBinds The binds that left from below it.
 * @return The reader with their terms in place of their variables.
 */
function substituteDepartedBinds(
  c: TransformationContext,
  expression: Algebra.Expression,
  departedBinds: readonly FloatingBind[],
): Algebra.Expression {
  return departedBinds.reduce((substituted, departed) =>
    departed.constructedTerm === undefined ||
    !collectVariableNames(c.astTransformer, substituted).has(departed.bind.variable.value) ?
      substituted :
      substituteTermInExpression(
        c,
        substituted,
        departed.bind.variable.value,
        departed.constructedTerm,
        departed.bindsCertainly,
      ), expression);
}

/**
 * The bind a stayer becomes once binds below it left: their terms are written into its expression.
 * @param c The context to transform in.
 * @param chain The binds of the chain of the stayer.
 * @param stayer The bind that stays.
 * @return Its bind, rewritten if a bind below it left.
 */
function rebindStayerAfterDepartures(
  c: TransformationContext,
  chain: readonly FloatingBind[],
  stayer: FloatingBind,
): ChainBind {
  const departedBelow = chain
    .filter(floatingBind => floatingBind.chainPosition < stayer.chainPosition && floatingBind.disposition !== 'stay');
  if (departedBelow.length === 0) {
    return stayer.bind;
  }
  const expression = substituteDepartedBinds(c, stayer.bind.expression, departedBelow);
  return { ...stayer.bind, expression, reads: collectVariableNames(c.astTransformer, expression) };
}

/**
 * Rebuild an operation from the dispositions of its binds: the stayers on their cores, the risers above it.
 * @param c The context to transform in.
 * @param peeled The inputs, with settled dispositions.
 * @param rebuildNode Builds the operation on its rewritten inputs, and rewrites what it reads of the risers.
 * @return The rewritten operation.
 */
function assembleRewrittenNode(
  c: TransformationContext,
  peeled: PeeledInputs,
  rebuildNode: (rewrittenInputs: Algebra.Operation[], risers: FloatingBind[]) => Algebra.Operation,
): Algebra.Operation {
  const rewrittenInputs = peeled.chains.map((chain, index) => replantExtends(
    c,
    chain.core,
    peeled.bindsPerInput[index]
      .filter(floatingBind => floatingBind.disposition === 'stay')
      .map(stayer => rebindStayerAfterDepartures(c, peeled.bindsPerInput[index], stayer)),
  ));
  // An absorbed bind is written out by the first of its group, which rises.
  const risers = peeled.allBinds.filter(floatingBind => floatingBind.disposition === 'rise');
  return replantExtends(c, rebuildNode(rewrittenInputs, risers), risers.map(floatingBind => floatingBind.bind));
}

/**
 * Check if every bind of an operation stays, in which case the operation is kept as it is.
 * @param peeled The inputs, with settled dispositions.
 * @return If no bind leaves.
 */
function noBindLeaves(peeled: PeeledInputs): boolean {
  return peeled.allBinds.every(floatingBind => floatingBind.disposition === 'stay');
}

/**
 * Let every stable bind rise, and settle what the readers and the order of the chains allow.
 * @param c The context to transform in.
 * @param peeled The inputs.
 * @param readers The expressions the operation evaluates.
 */
function letStableBindsRise(
  c: TransformationContext,
  peeled: PeeledInputs,
  readers: readonly Algebra.Expression[],
): void {
  for (const floatingBind of peeled.allBinds) {
    floatingBind.disposition = floatingBind.bindIsStable ? 'rise' : 'stay';
  }
  settleDispositions(c, peeled, floatingBind => readersAdmitSubstitution(c, peeled, readers, floatingBind));
}

/**
 * Float binds through a DISTINCT, REDUCED, SLICE or FROM, which keep the variables of each solution.
 * A stable bind gives the same value for the same solution, so it neither changes which solutions are distinct nor
 * their order.
 * @param c The context to transform in.
 * @param operation The operation.
 * @param sealed If it is a solution modifier of the query, which no bind rises into.
 * @param rebuildOperation Builds the operation on a new input.
 * @return The rewritten operation.
 */
function floatThroughSolutionPreservingOperation(
  c: TransformationContext,
  operation: Algebra.Distinct | Algebra.Reduced | Algebra.Slice | Algebra.From,
  sealed: boolean,
  rebuildOperation: (input: Algebra.Operation) => Algebra.Operation,
): Algebra.Operation {
  if (sealed) {
    return operation;
  }
  const peeled = peelInputs(c, [ operation.input ]);
  letStableBindsRise(c, peeled, []);
  return noBindLeaves(peeled) ?
    operation :
    assembleRewrittenNode(c, peeled, rewrittenInputs => rebuildOperation(rewrittenInputs[0]));
}

/**
 * Float binds through a FILTER, writing their terms into its condition.
 * @param c The context to transform in.
 * @param filter The filter.
 * @return The rewritten operation.
 */
function floatThroughFilter(c: TransformationContext, filter: Algebra.Filter): Algebra.Operation {
  const peeled = peelInputs(c, [ filter.input ]);
  letStableBindsRise(c, peeled, [ filter.expression ]);
  return noBindLeaves(peeled) ?
    filter :
    assembleRewrittenNode(c, peeled, (rewrittenInputs, risers) =>
      c.AF.createFilter(rewrittenInputs[0], substituteDepartedBinds(c, filter.expression, risers)));
}

/**
 * Float binds through an ORDER BY, writing their terms into its comparators and dropping those that become constant.
 * A bind maps each solution to one solution, so the order is the same below and above it.
 * @param c The context to transform in.
 * @param orderBy The ordering.
 * @return The rewritten operation.
 */
function floatThroughOrderBy(c: TransformationContext, orderBy: Algebra.OrderBy): Algebra.Operation {
  const peeled = peelInputs(c, [ orderBy.input ]);
  letStableBindsRise(c, peeled, orderBy.expressions);
  return noBindLeaves(peeled) ?
    withoutConstantComparators(c, orderBy) :
    assembleRewrittenNode(c, peeled, (rewrittenInputs, risers) => withoutConstantComparators(c, c.AF.createOrderBy(
      rewrittenInputs[0],
      orderBy.expressions.map(expression => substituteDepartedBinds(c, expression, risers)),
    )));
}

/**
 * Get the variables of the EXTEND chain on top of an operation that hold one value, or none, in every solution.
 * @param c The context to transform in.
 * @param operation The operation.
 * @return The names of those variables.
 */
function constantVariablesOf(c: TransformationContext, operation: Algebra.Operation): Set<string> {
  const constant = new Set<string>();
  // A bind only reads what comes before it in the chain, so one pass in evaluation order suffices.
  for (const bind of peelExtends(c, operation).binds) {
    if (isStableExpression(c, bind.expression) && [ ...bind.reads ].every(name => constant.has(name))) {
      constant.add(bind.variable.value);
    }
  }
  return constant;
}

/**
 * Drop the comparators of an ORDER BY that have one value over all solutions, and the ORDER BY if none are left.
 * Such a comparator ties every pair, and an ORDER BY only reorders solutions.
 * @param c The context to transform in.
 * @param orderBy The ordering.
 * @return The ordering on its other comparators, or its input if none are left.
 */
function withoutConstantComparators(c: TransformationContext, orderBy: Algebra.OrderBy): Algebra.Operation {
  const constant = constantVariablesOf(c, orderBy.input);
  const deciding = orderBy.expressions.filter(expression => !(isStableExpression(c, expression) &&
    [ ...collectVariableNames(c.astTransformer, expression) ].every(name => constant.has(name))));
  if (deciding.length === orderBy.expressions.length) {
    return orderBy;
  }
  return deciding.length === 0 ? orderBy.input : c.AF.createOrderBy(orderBy.input, deciding);
}

/**
 * Float binds through a PROJECT: a bind of a variable it discards is dropped, one of a variable it keeps rises.
 * @param c The context to transform in.
 * @param project The projection.
 * @param sealed If it is the projection of the query, above which no bind rises.
 * @return The rewritten operation.
 */
function floatThroughProject(c: TransformationContext, project: Algebra.Project, sealed: boolean): Algebra.Operation {
  const peeled = peelInputs(c, [ project.input ]);
  const projected = new Set(project.variables.map(variable => variable.value));
  for (const floatingBind of peeled.allBinds) {
    if (floatingBind.bindIsStable) {
      if (!projected.has(floatingBind.bind.variable.value)) {
        floatingBind.disposition = 'drop';
      } else if (!sealed && [ ...floatingBind.bind.reads ].every(name => projected.has(name))) {
        floatingBind.disposition = 'rise';
      }
    }
  }
  settleDispositions(c, peeled, () => true);
  return noBindLeaves(peeled) ?
    project :
    assembleRewrittenNode(c, peeled, (rewrittenInputs, risers) => {
      // A risen variable is bound above the projection, so it no longer projects it.
      const risen = new Set(risers.map(riser => riser.bind.variable.value));
      return c.AF.createProject(rewrittenInputs[0], project.variables.filter(variable => !risen.has(variable.value)));
    });
}

/**
 * Float binds through a GROUP, which drops a bind of a variable it does not read and lets none rise.
 * @param c The context to transform in.
 * @param group The grouping.
 * @return The rewritten operation.
 */
function floatThroughGroup(c: TransformationContext, group: Algebra.Group): Algebra.Operation {
  const peeled = peelInputs(c, [ group.input ]);
  // A grouping reads its keys and the variables its aggregates read and write.
  const readByGroup = new Set(group.variables.map(variable => variable.value));
  for (const aggregate of group.aggregates) {
    readByGroup.add(aggregate.variable.value);
    for (const name of collectVariableNames(c.astTransformer, aggregate.expression)) {
      readByGroup.add(name);
    }
  }
  for (const floatingBind of peeled.allBinds) {
    if (floatingBind.bindIsStable && !readByGroup.has(floatingBind.bind.variable.value)) {
      floatingBind.disposition = 'drop';
    }
  }
  settleDispositions(c, peeled, () => true);
  return noBindLeaves(peeled) ?
    group :
    assembleRewrittenNode(c, peeled, rewrittenInputs =>
      c.AF.createGroup(rewrittenInputs[0], group.variables, group.aggregates));
}

/**
 * Float binds through a GRAPH, which binds its graph variable outside the pattern below it.
 * A bind of the graph variable stays, and one reading it only rises if the pattern binds it certainly.
 * @param c The context to transform in.
 * @param graph The graph operation.
 * @return The rewritten operation.
 */
function floatThroughGraph(c: TransformationContext, graph: Algebra.Graph): Algebra.Operation {
  const peeled = peelInputs(c, [ graph.input ]);
  const graphVariableName = graph.name.termType === 'Variable' ? graph.name.value : undefined;
  for (const floatingBind of peeled.allBinds) {
    const mayRise = graphVariableName === undefined || (
      floatingBind.bind.variable.value !== graphVariableName &&
      (!floatingBind.bind.reads.has(graphVariableName) || floatingBind.scopeBelowBind.cVars.has(graphVariableName))
    );
    floatingBind.disposition = floatingBind.bindIsStable && mayRise ? 'rise' : 'stay';
  }
  settleDispositions(c, peeled, () => true);
  return noBindLeaves(peeled) ?
    graph :
    assembleRewrittenNode(c, peeled, rewrittenInputs => c.AF.createGraph(rewrittenInputs[0], graph.name));
}

/**
 * Float binds through a JOIN: one bind under (C1) and (C2), or identical binds of several operands at once.
 * Only a constructed term rises, as a join can give more solutions than its operands.
 * @param c The context to transform in.
 * @param join The join.
 * @return The rewritten operation.
 */
function floatThroughJoin(c: TransformationContext, join: Algebra.Join): Algebra.Operation {
  const peeled = peelInputs(c, join.input);
  const operands = join.input.map(input => cpMetaOf(c, input));
  groupIdenticalBinds(c, peeled);
  for (const floatingBind of peeled.allBinds) {
    if (floatingBind.bindIsStable && floatingBind.disposition === 'stay') {
      const carriers = floatingBind.mustLeaveWith;
      if (carriers.length > 1) {
        // Identical binds over certainly bound variables give the same value in a joined solution, so one suffices.
        // It rises if it is a constructed term, and otherwise stays where it is while the others are deleted.
        if (carriers.every(readsOnlyCertainlyBoundBelow)) {
          const mayRise = floatingBind.constructedTerm !== undefined &&
            variableOutOfScopeInOtherOperands(floatingBind, operands);
          collapseGroup(carriers, mayRise ? 'rise' : 'stay');
        }
      } else if (floatingBind.constructedTerm !== undefined &&
        variableOutOfScopeInOtherOperands(floatingBind, operands) &&
        readsSameValuesAbove(floatingBind, operands)) {
        floatingBind.disposition = 'rise';
      }
    }
  }
  settleDispositions(c, peeled, () => true);
  return noBindLeaves(peeled) ?
    join :
    assembleRewrittenNode(c, peeled, rewrittenInputs => c.AF.createJoin(rewrittenInputs, false));
}

/**
 * Float binds through a LEFT JOIN, out of its left operand only, as one of the right would bind unmatched solutions.
 * @param c The context to transform in.
 * @param leftJoin The optional.
 * @return The rewritten operation.
 */
function floatThroughLeftJoin(c: TransformationContext, leftJoin: Algebra.LeftJoin): Algebra.Operation {
  const peeled = peelInputs(c, leftJoin.input);
  const operands = leftJoin.input.map(input => cpMetaOf(c, input));
  for (const floatingBind of peeled.allBinds) {
    floatingBind.disposition = floatingBind.bindIsStable &&
      floatingBind.inputIndex === 0 &&
      floatingBind.constructedTerm !== undefined &&
      variableOutOfScopeInOtherOperands(floatingBind, operands) &&
      readsSameValuesAbove(floatingBind, operands) ?
      'rise' :
      'stay';
  }
  const readers = leftJoin.expression === undefined ? [] : [ leftJoin.expression ];
  settleDispositions(c, peeled, floatingBind => readersAdmitSubstitution(c, peeled, readers, floatingBind));
  return noBindLeaves(peeled) ?
    leftJoin :
    assembleRewrittenNode(c, peeled, (rewrittenInputs, risers) => c.AF.createLeftJoin(
      rewrittenInputs[0],
      rewrittenInputs[1],
      leftJoin.expression === undefined ? undefined : substituteDepartedBinds(c, leftJoin.expression, risers),
    ));
}

/**
 * Float binds through a MINUS, out of its left operand only, if its right operand never binds their variable.
 * @param c The context to transform in.
 * @param minus The minus.
 * @return The rewritten operation.
 */
function floatThroughMinus(c: TransformationContext, minus: Algebra.Minus): Algebra.Operation {
  const peeled = peelInputs(c, minus.input);
  const operands = minus.input.map(input => cpMetaOf(c, input));
  for (const floatingBind of peeled.allBinds) {
    floatingBind.disposition = floatingBind.bindIsStable &&
      floatingBind.inputIndex === 0 &&
      noOtherOperandBinds(floatingBind.bind.variable.value, floatingBind.inputIndex, operands) ?
      'rise' :
      'stay';
  }
  settleDispositions(c, peeled, () => true);
  return noBindLeaves(peeled) ?
    minus :
    assembleRewrittenNode(c, peeled, (rewrittenInputs) => {
      const rebuiltMinus = c.AF.createMinus(rewrittenInputs[0], rewrittenInputs[1]);
      if (minus.graphScopeVar !== undefined) {
        rebuiltMinus.graphScopeVar = minus.graphScopeVar;
      }
      return rebuiltMinus;
    });
}

/**
 * Float binds through a UNION, which only lets a bind rise that every branch carries.
 * @param c The context to transform in.
 * @param union The union.
 * @return The rewritten operation.
 */
function floatThroughUnion(c: TransformationContext, union: Algebra.Union): Algebra.Operation {
  const peeled = peelInputs(c, union.input);
  groupIdenticalBinds(c, peeled);
  for (const floatingBind of peeled.allBinds) {
    if (floatingBind.disposition === 'stay' && floatingBind.bindIsStable &&
      floatingBind.mustLeaveWith.length === union.input.length) {
      collapseGroup(floatingBind.mustLeaveWith, 'rise');
    }
  }
  settleDispositions(c, peeled, () => true);
  return noBindLeaves(peeled) ?
    union :
    assembleRewrittenNode(c, peeled, rewrittenInputs => c.AF.createUnion(rewrittenInputs, false));
}

/**
 * Group the identical stable binds of different inputs, at most one per input.
 * @param c The context to transform in.
 * @param peeled The inputs, whose binds get their group as {@link FloatingBind.mustLeaveWith}.
 */
function groupIdenticalBinds(c: TransformationContext, peeled: PeeledInputs): void {
  const groupsByVariable = new Map<string, FloatingBind[][]>();
  for (const floatingBind of peeled.allBinds) {
    if (floatingBind.bindIsStable) {
      const groups = groupsByVariable.get(floatingBind.bind.variable.value) ?? [];
      groupsByVariable.set(floatingBind.bind.variable.value, groups);
      const matchingGroup = groups.find(group =>
        group[0].inputIndex !== floatingBind.inputIndex &&
        expressionsEqual(group[0].bind.expression, floatingBind.bind.expression));
      if (matchingGroup === undefined) {
        groups.push(floatingBind.mustLeaveWith);
      } else {
        matchingGroup.push(floatingBind);
        floatingBind.mustLeaveWith = matchingGroup;
      }
    }
  }
}

/**
 * Collapse a group of identical binds onto its first bind, the others being absorbed into it.
 * @param group The group.
 * @param representative What the first bind does.
 */
function collapseGroup(group: FloatingBind[], representative: 'rise' | 'stay'): void {
  for (const [ index, member ] of group.entries()) {
    member.disposition = index === 0 ? representative : 'absorb';
  }
}

/**
 * (C1): check if the variable of a bind is out of scope in every operand that does not carry it.
 * @param floatingBind The bind.
 * @param operands What each operand binds.
 * @return If no other operand has the variable in scope.
 */
function variableOutOfScopeInOtherOperands(floatingBind: FloatingBind, operands: readonly CPMeta[]): boolean {
  const carrying = new Set(floatingBind.mustLeaveWith.map(carrier => carrier.inputIndex));
  return operands.every((operand, index) =>
    carrying.has(index) || !operand.vRanges.has(floatingBind.bind.variable.value));
}

/**
 * (C2): check if every variable a bind reads is certainly bound below it, or bound by no other operand.
 * @param floatingBind The bind.
 * @param operands What each operand binds.
 * @return If the bind reads the same values above the operation as below it.
 */
function readsSameValuesAbove(floatingBind: FloatingBind, operands: readonly CPMeta[]): boolean {
  return [ ...floatingBind.bind.reads ].every(name =>
    floatingBind.scopeBelowBind.cVars.has(name) || noOtherOperandBinds(name, floatingBind.inputIndex, operands));
}

/**
 * Check if every variable a bind reads is certainly bound where it is evaluated.
 * @param floatingBind The bind.
 * @return If it only reads certainly bound variables.
 */
function readsOnlyCertainlyBoundBelow(floatingBind: FloatingBind): boolean {
  return [ ...floatingBind.bind.reads ].every(name => floatingBind.scopeBelowBind.cVars.has(name));
}

/**
 * Check if no operand but one can bind a variable.
 * @param variableName The variable.
 * @param carrierIndex The index of the operand that may bind it.
 * @param operands What each operand binds.
 * @return If no other operand can bind it.
 */
function noOtherOperandBinds(variableName: string, carrierIndex: number, operands: readonly CPMeta[]): boolean {
  return operands.every((operand, index) => index === carrierIndex || operand.vRanges.neverBinds(variableName));
}
