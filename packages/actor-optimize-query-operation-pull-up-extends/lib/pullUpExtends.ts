import type { ChainBind, CPMeta, TransformationContext } from '@comunica/utils-mapping';
import {
  admitsTermSubstitution,
  collectVariableNames,
  constructedTermOf,
  containsExistenceExpression,
  cpMetaOf,
  expressionsEqual,
  expressionsEvaluatedBy,
  isOuterVariable,
  isStableExpression,
  isSubsetOf,
  leaveExistencePatterns,
  operationTransformer,
  peelExtends,
  querySolutionModifiersOf,
  replantExtends,
  rewriteInExistenceScopes,
  patternsAdmitTermSubstitution,
  substituteTermInExpression,
  substituteTermInPattern,
  variablesReadByGroup,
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
 * A bind is deleted at a PROJECT or GROUP that discards its variable, which keeps the solutions as an EXTEND is total,
 * at a CONSTRUCT whose template does not read it or gets its term written in its place,
 * and at a JOIN or UNION where an identical bind of another operand stands for it.
 * Nothing rises into the solution modifiers of the query, nor out of an EXISTS, and nothing moves within a SERVICE,
 * whose endpoint gets its pattern as SPARQL, which has no empty projection.
 * A column of a VALUES that holds the same term in every row is a bind of that term, unless the outer solution of an
 * EXISTS may bind its variable.
 */

/** What a bind does with the operation it stands under. */
type Disposition =
  /** Stays where it is, below the operation. */
  'stay' |
  /** Rises above the operation. */
  'rise' |
  /** Is deleted: the operation discards its variable or takes its term, or an identical bind of another input does. */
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
  cores: Algebra.Operation[];
  /** The binds of each input, in evaluation order. */
  bindsPerInput: FloatingBind[][];
  /** Every bind, by input and then in evaluation order, which is the order risers are written in. */
  allBinds: FloatingBind[];
}

/** What an operation or a bind reads: an expression it evaluates, or the template a CONSTRUCT instantiates. */
type Reader = Pick<ChainBind, 'reads'> & (Pick<ChainBind, 'expression'> | Pick<Algebra.Construct, 'template'>);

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
  const solutionPreserving = {
    transform: (copy: Algebra.Distinct | Algebra.Reduced | Algebra.Slice | Algebra.From, original: Algebra.Operation) =>
      sealed.has(original) ? copy : floatThroughSolutionPreservingOperation(c, copy),
  };
  // An EXTEND has no callback, as a chain is decided by the operation above it; an operation without one is a barrier.
  return operationTransformer.transformNode<'unsafe', Algebra.Operation>(operation, {
    [Algebra.Types.FILTER]: { transform: filter => floatThroughFilter(c, filter) },
    [Algebra.Types.PROJECT]: {
      transform: (project, original) => floatThroughProject(c, project, sealed.has(original)),
    },
    [Algebra.Types.GROUP]: { transform: group => floatThroughGroup(c, group) },
    [Algebra.Types.ORDER_BY]: { transform: orderBy => floatThroughOrderBy(c, orderBy) },
    [Algebra.Types.GRAPH]: { transform: graph => floatThroughGraph(c, graph) },
    [Algebra.Types.JOIN]: { transform: join => floatThroughJoin(c, join) },
    [Algebra.Types.LEFT_JOIN]: { transform: leftJoin => floatThroughLeftJoin(c, leftJoin) },
    [Algebra.Types.MINUS]: { transform: minus => floatThroughMinus(c, minus) },
    [Algebra.Types.UNION]: { transform: union => floatThroughUnion(c, union) },
    [Algebra.Types.CONSTRUCT]: { transform: construct => floatIntoConstruct(c, construct) },
    [Algebra.Types.VALUES]: { transform: values => bindConstantColumns(c, values) },
    [Algebra.Types.DISTINCT]: solutionPreserving,
    [Algebra.Types.REDUCED]: solutionPreserving,
    [Algebra.Types.SLICE]: solutionPreserving,
    [Algebra.Types.FROM]: solutionPreserving,
    [Algebra.Types.EXPRESSION]: leaveExistencePatterns,
    [Algebra.Types.SERVICE]: { preVisitor: () => ({ continue: false }) },
  });
}

/**
 * Write each column of a VALUES that holds the same term in every row as a bind of it, which floats as any other.
 * @param c The context to transform in.
 * @param values The VALUES.
 * @return The VALUES without those columns under their binds, or the VALUES itself if it has none.
 */
function bindConstantColumns(c: TransformationContext, values: Algebra.Values): Algebra.Operation {
  const constants = values.variables
    // A VALUES joins with the outer solution of an EXISTS, while a BIND of a variable of that solution is undefined
    .filter(variable => !isOuterVariable(c.existenceScope, variable.value))
    .flatMap((variable) => {
      const [ term, ...others ] = values.bindings.map(row => row[variable.value]);
      return term && others.every(other => other?.equals(term)) ? [{ variable, term }] : [];
    });
  if (constants.length === 0) {
    return values;
  }
  const constantNames = new Set(constants.map(({ variable }) => variable.value));
  const variables = values.variables.filter(variable => !constantNames.has(variable.value));
  const bindings = values.bindings.map(row =>
    Object.fromEntries(Object.entries(row).filter(([ name ]) => !constantNames.has(name))));
  return constants.reduce<Algebra.Operation>((input, { variable, term }) =>
    c.AF.createExtend(input, variable, c.AF.createTermExpression(term)), c.AF.createValues(variables, bindings));
}

/**
 * Float the binds on top of the inputs of an operation through it.
 * @param c The context to transform in.
 * @param operation The operation, as the traversal copied it.
 * @param inputs Its inputs.
 * @param decide Gives each bind its disposition, before the readers and the order of the chains are checked.
 * @param rebuild Builds the operation on its rewritten inputs, writing the terms of departed binds into what it reads.
 * @return The rewritten operation, or the operation itself if no bind leaves.
 */
function floatThrough(
  c: TransformationContext,
  operation: Algebra.Operation,
  inputs: readonly Algebra.Operation[],
  decide: (peeled: PeeledInputs) => void,
  rebuild: (rewrittenInputs: Algebra.Operation[], departed: FloatingBind[]) => Algebra.Operation,
): Algebra.Operation {
  const peeled = peelInputs(c, inputs);
  if (peeled.allBinds.length === 0) {
    return operation;
  }
  decide(peeled);
  settleDispositions(c, peeled, readersOf(c, operation));
  return peeled.allBinds.every(floatingBind => floatingBind.disposition === 'stay') ?
    operation :
    assembleRewrittenNode(c, peeled, rebuild);
}

/**
 * Get what an operation reads of the binds below it.
 * @param c The context to transform in.
 * @param operation The operation.
 * @return The template of a CONSTRUCT, or else the expressions the operation evaluates.
 */
function readersOf(c: TransformationContext, operation: Algebra.Operation): Reader[] {
  if (operation.type === Algebra.Types.CONSTRUCT) {
    const { template } = operation;
    return [{ template, reads: collectVariableNames(c.astTransformer, template) }];
  }
  return expressionsEvaluatedBy(operation)
    .map(expression => ({ expression, reads: collectVariableNames(c.astTransformer, expression) }));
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
      bindIsStable: !scopeBelowBind.vRanges.has(bind.variable.value) && isStableExpression(c, bind.expression),
      constructedTerm: constructedTermOf(bind.expression),
      bindsCertainly: cpMetaOf(c, bind.extendNode).cVars.has(bind.variable.value),
      scopeBelowBind,
      disposition: 'stay',
      mustLeaveWith: [],
    };
    floatingBind.mustLeaveWith = [ floatingBind ];
    return floatingBind;
  }));
  return { cores: chains.map(chain => chain.core), bindsPerInput, allBinds: bindsPerInput.flat() };
}

/**
 * Keep the binds that may not leave until no bind changes, as keeping one can keep others that read it.
 * This terminates, as a bind only ever moves from leaving to staying.
 * @param c The context to transform in.
 * @param peeled The binds, with their first disposition.
 * @param readers What the operation reads, see {@link readersOf}.
 */
function settleDispositions(c: TransformationContext, peeled: PeeledInputs, readers: readonly Reader[]): void {
  let changed = true;
  while (changed) {
    changed = false;
    for (const floatingBind of peeled.allBinds) {
      if (floatingBind.disposition !== 'stay' &&
        (!readers.every(reader => readerAdmitsSubstitution(c, peeled, reader, floatingBind)) ||
          !chainOrderAllows(c, peeled, floatingBind))) {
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
  return peeled.bindsPerInput[floatingBind.inputIndex].slice(floatingBind.chainPosition + 1).every(above =>
    above.disposition !== 'stay' ||
    (!floatingBind.bind.reads.has(above.bind.variable.value) &&
      readerAdmitsSubstitution(c, peeled, above.bind, floatingBind)));
}

/**
 * Check if `e` of a bind may be written into a reader in place of `?x`.
 * Where `e` errors, `?x` is unbound and the reader raises the same type error, which SPARQL does not tell apart.
 * @param c The context to transform in.
 * @param peeled The binds of the operation.
 * @param reader What may read `?x`.
 * @param floatingBind The bind that passes it.
 * @return If the reader does not read `?x`, or admits the term the bind constructs in its place.
 */
function readerAdmitsSubstitution(
  c: TransformationContext,
  peeled: PeeledInputs,
  reader: Reader,
  floatingBind: FloatingBind,
): boolean {
  const variableName = floatingBind.bind.variable.value;
  if (!reader.reads.has(variableName)) {
    return true;
  }
  // Only a constructed term is written in, as anything else would be evaluated again.
  const term = floatingBind.constructedTerm;
  if (term === undefined) {
    return false;
  }
  // The term may not read another bind of its chain that leaves: one below is unbound where the reader stays, and one
  // above is bound where a template reads it.
  if (peeled.bindsPerInput[floatingBind.inputIndex].some(other => other !== floatingBind &&
    other.disposition !== 'stay' && floatingBind.bind.reads.has(other.bind.variable.value))) {
    return false;
  }
  if ('template' in reader) {
    return patternsAdmitTermSubstitution(reader.template, variableName, term);
  }
  // Never into an EXISTS, whose pattern reads an unbound `?x` as a variable that matches anything.
  return !containsExistenceExpression(reader.expression) &&
    admitsTermSubstitution(c, reader.expression, variableName, term, floatingBind.bindsCertainly);
}

/**
 * Write the term of every bind that left from below a reader into it, such as an expression or a template pattern.
 * @param c The context to transform in.
 * @param reader The reader.
 * @param departedBinds The binds that left from below it.
 * @param substitute Writes a term into the reader in place of a variable.
 * @return The reader with their terms in place of their variables.
 */
function substituteDepartedBinds<T>(
  c: TransformationContext,
  reader: T,
  departedBinds: readonly FloatingBind[],
  substitute: (c: TransformationContext, reader: T, variableName: string, term: RDF.Term, certain: boolean) => T,
): T {
  return departedBinds.reduce((substituted, { bind, constructedTerm, bindsCertainly }) =>
    constructedTerm === undefined ?
      substituted :
      substitute(c, substituted, bind.variable.value, constructedTerm, bindsCertainly), reader);
}

/**
 * Rebuild an operation from the dispositions of its binds: the stayers on their cores, the risers above it.
 * Binds below a stayer that left have their terms written into its expression.
 * @param c The context to transform in.
 * @param peeled The inputs, with settled dispositions.
 * @param rebuild Builds the operation on its rewritten inputs, and rewrites what it reads of the departed binds.
 * @return The rewritten operation.
 */
function assembleRewrittenNode(
  c: TransformationContext,
  peeled: PeeledInputs,
  rebuild: (rewrittenInputs: Algebra.Operation[], departed: FloatingBind[]) => Algebra.Operation,
): Algebra.Operation {
  const rewrittenInputs = peeled.cores.map((core, index) => {
    const chain = peeled.bindsPerInput[index];
    return replantExtends(c, core, chain
      .filter(floatingBind => floatingBind.disposition === 'stay')
      .map(stayer => ({
        ...stayer.bind,
        expression: substituteDepartedBinds(
          c,
          stayer.bind.expression,
          chain.slice(0, stayer.chainPosition).filter(below => below.disposition !== 'stay'),
          substituteTermInExpression,
        ),
      })));
  });
  // A dropped bind is not written out: its variable is discarded, its term taken, or an identical bind stands for it.
  const departed = peeled.allBinds.filter(floatingBind => floatingBind.disposition !== 'stay');
  const risers = departed.filter(floatingBind => floatingBind.disposition === 'rise');
  return replantExtends(c, rebuild(rewrittenInputs, departed), risers.map(floatingBind => floatingBind.bind));
}

/**
 * Let every stable bind rise, before the readers and the order of the chains are checked.
 * @param peeled The inputs.
 */
function letStableBindsRise(peeled: PeeledInputs): void {
  for (const floatingBind of peeled.allBinds) {
    if (floatingBind.bindIsStable) {
      floatingBind.disposition = 'rise';
    }
  }
}

/**
 * Drop every stable bind the operation discards, before the readers and the order of the chains are checked.
 * @param peeled The inputs.
 * @param discards Checks if the operation discards the variable of a bind, or takes its term in its place.
 */
function dropStableBinds(peeled: PeeledInputs, discards: (floatingBind: FloatingBind) => boolean): void {
  for (const floatingBind of peeled.allBinds) {
    if (floatingBind.bindIsStable && discards(floatingBind)) {
      floatingBind.disposition = 'drop';
    }
  }
}

/**
 * Float binds through a DISTINCT, REDUCED, SLICE or FROM, which keep the variables of each solution.
 * A stable bind gives the same value for the same solution, so it neither changes which solutions are distinct nor
 * their order.
 * @param c The context to transform in.
 * @param operation The operation.
 * @return The rewritten operation.
 */
function floatThroughSolutionPreservingOperation(
  c: TransformationContext,
  operation: Algebra.Distinct | Algebra.Reduced | Algebra.Slice | Algebra.From,
): Algebra.Operation {
  return floatThrough(c, operation, [ operation.input ], letStableBindsRise, ([ input ]) => ({ ...operation, input }));
}

/**
 * Float binds through a FILTER, writing their terms into its condition.
 * @param c The context to transform in.
 * @param filter The filter.
 * @return The rewritten operation.
 */
function floatThroughFilter(c: TransformationContext, filter: Algebra.Filter): Algebra.Operation {
  return floatThrough(c, filter, [ filter.input ], letStableBindsRise, ([ input ], departed) =>
    ({
      ...filter,
      input,
      expression: substituteDepartedBinds(c, filter.expression, departed, substituteTermInExpression),
    }));
}

/**
 * Float binds through an ORDER BY, writing their terms into its comparators and dropping those that become constant.
 * A bind maps each solution to one solution, so the order is the same below and above it.
 * @param c The context to transform in.
 * @param orderBy The ordering.
 * @return The rewritten operation.
 */
function floatThroughOrderBy(c: TransformationContext, orderBy: Algebra.OrderBy): Algebra.Operation {
  const rewritten = floatThrough(c, orderBy, [ orderBy.input ], letStableBindsRise, ([ input ], departed) =>
    withoutConstantComparators(c, {
      ...orderBy,
      input,
      expressions: orderBy.expressions
        .map(expression => substituteDepartedBinds(c, expression, departed, substituteTermInExpression)),
    }));
  return rewritten === orderBy ? withoutConstantComparators(c, orderBy) : rewritten;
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
    if (isStableExpression(c, bind.expression) && isSubsetOf(bind.reads, constant)) {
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
    isSubsetOf(collectVariableNames(c.astTransformer, expression), constant)));
  if (deciding.length === orderBy.expressions.length) {
    return orderBy;
  }
  return deciding.length === 0 ? orderBy.input : { ...orderBy, expressions: deciding };
}

/**
 * Float binds through a PROJECT: a bind of a variable it discards is dropped, one of a variable it keeps rises.
 * @param c The context to transform in.
 * @param project The projection.
 * @param sealed If it is the projection of the query, above which no bind rises.
 * @return The rewritten operation.
 */
function floatThroughProject(c: TransformationContext, project: Algebra.Project, sealed: boolean): Algebra.Operation {
  const projected = new Set(project.variables.map(variable => variable.value));
  return floatThrough(c, project, [ project.input ], (peeled) => {
    for (const floatingBind of peeled.allBinds) {
      if (floatingBind.bindIsStable) {
        if (!projected.has(floatingBind.bind.variable.value)) {
          floatingBind.disposition = 'drop';
        } else if (!sealed && isSubsetOf(floatingBind.bind.reads, projected)) {
          floatingBind.disposition = 'rise';
        }
      }
    }
  }, ([ input ], departed) => {
    // A departed variable is bound above the projection, or was not projected, so it no longer projects it.
    const departedNames = new Set(departed.map(floatingBind => floatingBind.bind.variable.value));
    return { ...project, input, variables: project.variables.filter(variable => !departedNames.has(variable.value)) };
  });
}

/**
 * Float binds through a GROUP, which drops a bind of a variable it does not read and lets none rise.
 * @param c The context to transform in.
 * @param group The grouping.
 * @return The rewritten operation.
 */
function floatThroughGroup(c: TransformationContext, group: Algebra.Group): Algebra.Operation {
  return floatThrough(c, group, [ group.input ], (peeled) => {
    const readByGroup = variablesReadByGroup(c, group);
    dropStableBinds(peeled, floatingBind => !readByGroup.has(floatingBind.bind.variable.value));
  }, ([ input ]) => ({ ...group, input }));
}

/**
 * Float binds through a GRAPH, which binds its graph variable outside the pattern below it.
 * A bind of the graph variable stays, and one reading it only rises if the pattern binds it certainly.
 * @param c The context to transform in.
 * @param graph The graph operation.
 * @return The rewritten operation.
 */
function floatThroughGraph(c: TransformationContext, graph: Algebra.Graph): Algebra.Operation {
  const graphVariableName = graph.name.termType === 'Variable' ? graph.name.value : undefined;
  return floatThrough(c, graph, [ graph.input ], (peeled) => {
    for (const floatingBind of peeled.allBinds) {
      const mayRise = graphVariableName === undefined || (
        floatingBind.bind.variable.value !== graphVariableName &&
        (!floatingBind.bind.reads.has(graphVariableName) || floatingBind.scopeBelowBind.cVars.has(graphVariableName))
      );
      if (floatingBind.bindIsStable && mayRise) {
        floatingBind.disposition = 'rise';
      }
    }
  }, ([ input ]) => ({ ...graph, input }));
}

/**
 * Float binds through a JOIN: one bind under (C1) and (C2), or identical binds of several operands at once.
 * Only a constructed term rises, as a join can give more solutions than its operands.
 * @param c The context to transform in.
 * @param join The join.
 * @return The rewritten operation.
 */
function floatThroughJoin(c: TransformationContext, join: Algebra.Join): Algebra.Operation {
  return floatThrough(c, join, join.input, (peeled) => {
    const operands = join.input.map(input => cpMetaOf(c, input));
    groupIdenticalBinds(peeled);
    for (const floatingBind of peeled.allBinds) {
      if (floatingBind.bindIsStable && floatingBind.disposition === 'stay') {
        const carriers = floatingBind.mustLeaveWith;
        if (carriers.length > 1) {
          // Identical binds over certainly bound variables give the same value in a joined solution, so one suffices.
          // It rises if it is a constructed term, and otherwise stays where it is while the others are deleted.
          if (carriers.every(carrier => isSubsetOf(carrier.bind.reads, carrier.scopeBelowBind.cVars))) {
            const mayRise = floatingBind.constructedTerm !== undefined &&
              variableOutOfScopeInOtherOperands(floatingBind, operands);
            collapseGroup(carriers, mayRise ? 'rise' : 'stay');
          }
        } else if (mayRiseOutOfJoin(floatingBind, operands)) {
          floatingBind.disposition = 'rise';
        }
      }
    }
  }, input => ({ ...join, input: withoutEmptySolutions(input) }));
}

/**
 * Drop the operands of a join that are the one empty solution, such as a VALUES whose columns all left as binds.
 * @param operands The operands.
 * @return The other operands, or the first operand if there are none.
 */
function withoutEmptySolutions(operands: Algebra.Operation[]): Algebra.Operation[] {
  const others = operands.filter(operand => operand.type !== Algebra.Types.VALUES ||
    operand.variables.length > 0 || operand.bindings.length !== 1);
  return others.length > 0 ? others : operands.slice(0, 1);
}

/**
 * Float binds through a LEFT JOIN, out of its left operand only, as one of the right would bind unmatched solutions.
 * @param c The context to transform in.
 * @param leftJoin The optional.
 * @return The rewritten operation.
 */
function floatThroughLeftJoin(c: TransformationContext, leftJoin: Algebra.LeftJoin): Algebra.Operation {
  return floatThrough(c, leftJoin, leftJoin.input, (peeled) => {
    const operands = leftJoin.input.map(input => cpMetaOf(c, input));
    for (const floatingBind of peeled.bindsPerInput[0]) {
      if (floatingBind.bindIsStable && mayRiseOutOfJoin(floatingBind, operands)) {
        floatingBind.disposition = 'rise';
      }
    }
  }, ([ left, right ], departed) => ({
    ...leftJoin,
    input: [ left, right ],
    ...leftJoin.expression && {
      expression: substituteDepartedBinds(c, leftJoin.expression, departed, substituteTermInExpression),
    },
  }));
}

/**
 * Float binds through a MINUS, out of its left operand only, if its right operand never binds their variable.
 * @param c The context to transform in.
 * @param minus The minus.
 * @return The rewritten operation.
 */
function floatThroughMinus(c: TransformationContext, minus: Algebra.Minus): Algebra.Operation {
  return floatThrough(c, minus, minus.input, (peeled) => {
    const operands = minus.input.map(input => cpMetaOf(c, input));
    for (const floatingBind of peeled.bindsPerInput[0]) {
      if (floatingBind.bindIsStable && noOtherOperandBinds(floatingBind.bind.variable.value, 0, operands)) {
        floatingBind.disposition = 'rise';
      }
    }
  }, ([ left, right ]) => ({ ...minus, input: [ left, right ]}));
}

/**
 * Float binds through a UNION, which only lets a bind rise that every branch carries.
 * @param c The context to transform in.
 * @param union The union.
 * @return The rewritten operation.
 */
function floatThroughUnion(c: TransformationContext, union: Algebra.Union): Algebra.Operation {
  return floatThrough(c, union, union.input, (peeled) => {
    groupIdenticalBinds(peeled);
    for (const floatingBind of peeled.allBinds) {
      if (floatingBind.disposition === 'stay' && floatingBind.bindIsStable &&
        floatingBind.mustLeaveWith.length === union.input.length) {
        collapseGroup(floatingBind.mustLeaveWith, 'rise');
      }
    }
  }, input => ({ ...union, input }));
}

/**
 * Float binds into a CONSTRUCT, which drops a bind its template does not read, or whose term the template admits.
 * Such a term, a renamed variable included, instantiates the template the same as the variable bound to it, so it is
 * written in its place.
 * @param c The context to transform in.
 * @param construct The construct.
 * @return The rewritten operation.
 */
function floatIntoConstruct(c: TransformationContext, construct: Algebra.Construct): Algebra.Operation {
  // The template is a reader, so settling keeps the binds whose term it does not admit.
  const dropEveryStableBind = (peeled: PeeledInputs): void => dropStableBinds(peeled, () => true);
  return floatThrough(c, construct, [ construct.input ], dropEveryStableBind, ([ input ], departed) => ({
    ...construct,
    input,
    template: construct.template
      .map(pattern => substituteDepartedBinds(c, pattern, departed, substituteTermInPattern)),
  }));
}

/**
 * Group the identical stable binds of different inputs, at most one per input.
 * @param peeled The inputs, whose binds get their group as {@link FloatingBind.mustLeaveWith}.
 */
function groupIdenticalBinds(peeled: PeeledInputs): void {
  // Identical binds share their variable and the term they construct, so each bind is compared with few others.
  const groupsByKey = new Map<string, FloatingBind[][]>();
  for (const floatingBind of peeled.allBinds) {
    if (floatingBind.bindIsStable) {
      const term = floatingBind.constructedTerm;
      const key = JSON.stringify([ floatingBind.bind.variable.value, term?.termType, term?.value ]);
      const groups = groupsByKey.get(key) ?? [];
      groupsByKey.set(key, groups);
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
 * Collapse a group of identical binds onto its first bind, deleting the others.
 * @param group The group.
 * @param representative What the first bind does.
 */
function collapseGroup(group: FloatingBind[], representative: 'rise' | 'stay'): void {
  for (const [ index, member ] of group.entries()) {
    member.disposition = index === 0 ? representative : 'drop';
  }
}

/**
 * Check if a bind may rise out of a join of its operand: it is a constructed term, as a join can give more solutions
 * than its operands, under (C1) and (C2).
 * @param floatingBind The bind.
 * @param operands What each operand binds.
 * @return If it may rise.
 */
function mayRiseOutOfJoin(floatingBind: FloatingBind, operands: readonly CPMeta[]): boolean {
  return floatingBind.constructedTerm !== undefined &&
    variableOutOfScopeInOtherOperands(floatingBind, operands) &&
    readsSameValuesAbove(floatingBind, operands);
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
 * Check if no operand but one can bind a variable.
 * @param variableName The variable.
 * @param carrierIndex The index of the operand that may bind it.
 * @param operands What each operand binds.
 * @return If no other operand can bind it.
 */
function noOtherOperandBinds(variableName: string, carrierIndex: number, operands: readonly CPMeta[]): boolean {
  return operands.every((operand, index) => index === carrierIndex || operand.vRanges.neverBinds(variableName));
}
