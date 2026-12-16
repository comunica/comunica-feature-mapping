import type { TransformationContext } from '@comunica/utils-mapping';
import {
  collectVariableNames,
  cpMetaOf,
  expressionsEvaluatedBy,
  isSubsetOf,
  termVars,
  unionSets,
  variablesReadByGroup,
} from '@comunica/utils-mapping';
import { Algebra } from '@traqula/algebra-transformations-1-2';

/**
 * @fileoverview Top-down, each operation learns which variables of its solutions the operations above read.
 * A BIND and a projection keep the multiplicity of their input, so neither changes what is read when it drops a
 * variable that is not.
 * A DISTINCT or REDUCED tells solutions apart by all their variables, so below it every variable is read
 * up to the next projection.
 * Nothing changes inside an EXISTS, whose pattern reads the solution it is evaluated for, or inside a SERVICE.
 * A projection that keeps every variable of the projection, CONSTRUCT template or ASK right above it, possibly
 * through unions and filters, and every variable those filters read, is dropped, as projecting twice is projecting
 * once, and a projection distributes over a union and commutes with a filter that only reads what it keeps.
 */

/** The variables of the solutions of an operation that the operations above read: a set of names, or all. */
type ReadVariables = Set<string> | 'all';

/**
 * Drop every BIND whose variable nothing above reads, narrow every projection to the variables read above it,
 * and drop a projection that the projection, CONSTRUCT or ASK right above it makes redundant.
 * @param c The context, with the binding analysis.
 * @param operation The operation.
 * @param readAbove The variables of its solutions that the operations above read.
 * @return The operation without unread variables.
 */
export function pushDownProjections(
  c: TransformationContext,
  operation: Algebra.Operation,
  readAbove: ReadVariables = 'all',
): Algebra.Operation {
  switch (operation.type) {
    case Algebra.Types.PROJECT:
      // Narrow the projection to the variables read above it
      return pushDownIntoProject(c, operation, readAbove);
    case Algebra.Types.EXTEND:
      if (readAbove !== 'all' && !readAbove.has(operation.variable.value)) {
        // Drop the extend
        return pushDownProjections(c, operation.input, readAbove);
      }
      // A BIND that is read reads its expression, as a FILTER does: falls through.
    case Algebra.Types.FILTER:
    case Algebra.Types.ORDER_BY:
      return pushDownIntoInput(c, operation, withEvaluatedReads(c, operation, readAbove));
    case Algebra.Types.SLICE:
    case Algebra.Types.FROM:
      return pushDownIntoInput(c, operation, readAbove);
    case Algebra.Types.DISTINCT:
    case Algebra.Types.REDUCED:
      return pushDownIntoInput(c, operation, 'all');
    case Algebra.Types.GRAPH:
      return pushDownIntoInput(c, operation, withReads(readAbove, termVars(operation.name)));
    case Algebra.Types.GROUP:
      return pushDownIntoInput(c, operation, readByGroup(c, operation));
    case Algebra.Types.CONSTRUCT:
      return pushDownIntoProjectingOperation(c, operation, collectVariableNames(c.astTransformer, operation.template));
    case Algebra.Types.ASK:
      return pushDownIntoProjectingOperation(c, operation, new Set());
    case Algebra.Types.UNION:
      return { ...operation, input: operation.input.map(input => pushDownProjections(c, input, readAbove)) };
    case Algebra.Types.JOIN:
      return { ...operation, input: pushDownIntoOperands(c, operation.input, operation.input.map(() => readAbove)) };
    case Algebra.Types.LEFT_JOIN: {
      const readByLeftJoin = withEvaluatedReads(c, operation, readAbove);
      const [ left, right ] = pushDownIntoOperands(c, operation.input, [ readByLeftJoin, readByLeftJoin ]);
      return { ...operation, input: [ left, right ]};
    }
    case Algebra.Types.MINUS: {
      // The right operand only removes the solutions it is compatible with, which only reads their shared variables.
      const [ left, right ] = pushDownIntoOperands(c, operation.input, [ readAbove, new Set() ]);
      return { ...operation, input: [ left, right ]};
    }
    // A SERVICE is evaluated by its endpoint, and other operations are kept as they are.
    default:
      return operation;
  }
}

/**
 * Push down into the input of an operation.
 * @param c The context, with the binding analysis.
 * @param operation The operation.
 * @param readByOperation The variables of its input that it and the operations above read.
 * @return The operation on the rewritten input.
 */
function pushDownIntoInput<T extends Algebra.Single>(
  c: TransformationContext,
  operation: T,
  readByOperation: ReadVariables,
): T {
  return { ...operation, input: pushDownProjections(c, operation.input, readByOperation) };
}

/**
 * Narrow a projection to the variables read above it, keeping one if none are, as SPARQL has no empty projection.
 * @param c The context, with the binding analysis.
 * @param project The projection.
 * @param readAbove The variables of its solutions that the operations above read.
 * @return The narrowed projection, without the projections below it that it makes redundant.
 */
function pushDownIntoProject(
  c: TransformationContext,
  project: Algebra.Project,
  readAbove: ReadVariables,
): Algebra.Project {
  const read = readAbove === 'all' ?
    project.variables :
    project.variables.filter(variable => readAbove.has(variable.value));
  const variables = read.length > 0 ? read : project.variables.slice(0, 1);
  return {
    ...pushDownIntoProjectingOperation(c, project, new Set(variables.map(variable => variable.value))),
    variables,
  };
}

/**
 * Push down into the input of an operation that only keeps some variables of its solutions, such as a projection,
 * and drop the projections right below it that keep all of them.
 * @param c The context, with the binding analysis.
 * @param operation The projection, CONSTRUCT or ASK.
 * @param projected The variables of its input that it keeps.
 * @return The operation on the rewritten input.
 */
function pushDownIntoProjectingOperation<T extends Algebra.Project | Algebra.Construct | Algebra.Ask>(
  c: TransformationContext,
  operation: T,
  projected: Set<string>,
): T {
  const input = pushDownProjections(c, operation.input, projected);
  return { ...operation, input: withoutRedundantProjections(c, input, projected) };
}

/**
 * Drop the projections right below a projection, possibly through unions and filters, that keep every variable read
 * above them.
 * @param c The context, with the binding analysis.
 * @param input The input of the projection.
 * @param readAbove The variables of its solutions that the operations up to the projection read.
 * @return The input without those projections.
 */
function withoutRedundantProjections(
  c: TransformationContext,
  input: Algebra.Operation,
  readAbove: Set<string>,
): Algebra.Operation {
  switch (input.type) {
    case Algebra.Types.PROJECT:
      return isSubsetOf(readAbove, new Set(input.variables.map(variable => variable.value))) ?
        withoutRedundantProjections(c, input.input, readAbove) :
        input;
    case Algebra.Types.UNION:
      return { ...input, input: input.input.map(operand => withoutRedundantProjections(c, operand, readAbove)) };
    case Algebra.Types.FILTER:
      // A filter binds no variable, so a variable that a projection below it hides only matters if the filter reads it
      return { ...input, input: withoutRedundantProjections(c, input.input, withEvaluatedReads(c, input, readAbove)) };
    default:
      return input;
  }
}

/**
 * Push down into the operands of a join, which reads the variables that several of them may bind.
 * @param c The context, with the binding analysis.
 * @param operands The operands.
 * @param readAboveOperands Per operand, the other variables of its solutions that are read.
 * @return The rewritten operands.
 */
function pushDownIntoOperands(
  c: TransformationContext,
  operands: readonly Algebra.Operation[],
  readAboveOperands: readonly ReadVariables[],
): Algebra.Operation[] {
  const seen = new Set<string>();
  const shared = new Set<string>();
  for (const operand of operands) {
    for (const name of cpMetaOf(c, operand).vRanges.keys()) {
      (seen.has(name) ? shared : seen).add(name);
    }
  }
  return operands.map((operand, index) => pushDownProjections(c, operand, withReads(readAboveOperands[index], shared)));
}

/**
 * Get the variables that a GROUP reads of its input, or all for an aggregate over distinct solutions like
 * `COUNT(DISTINCT *)`.
 * @param c The context, with the binding analysis.
 * @param group The grouping.
 * @return The variables it reads.
 */
function readByGroup(c: TransformationContext, group: Algebra.Group): ReadVariables {
  const countsDistinctSolutions = group.aggregates.some(aggregate =>
    aggregate.distinct && aggregate.expression.subType === Algebra.ExpressionTypes.WILDCARD);
  return countsDistinctSolutions ? 'all' : variablesReadByGroup(c, group);
}

/**
 * Add the variables that the expressions of an operation read to those read above it.
 * @param c The context, with the binding analysis.
 * @param operation The operation, such as a FILTER.
 * @param readAbove The variables of its solutions that the operations above read.
 * @return The variables of its input that are read.
 */
function withEvaluatedReads<T extends ReadVariables>(
  c: TransformationContext,
  operation: Algebra.Operation,
  readAbove: T,
): T | Set<string> {
  return withReads(readAbove, collectVariableNames(c.astTransformer, expressionsEvaluatedBy(operation)));
}

/**
 * Add the variables that an operation reads to those read above it.
 * @param readAbove The variables of its solutions that the operations above read.
 * @param reads The variables it reads.
 * @return The variables of its input that are read.
 */
function withReads<T extends ReadVariables>(readAbove: T, reads: Set<string>): T | Set<string> {
  return readAbove === 'all' || isSubsetOf(reads, readAbove) ? readAbove : unionSets([ readAbove, reads ]);
}
