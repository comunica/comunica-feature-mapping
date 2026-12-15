import type { TransformationContext } from '@comunica/utils-mapping';
import {
  collectVariableNames,
  cpMetaOf,
  expressionsEvaluatedBy,
  termVars,
  unionSets,
} from '@comunica/utils-mapping';
import { Algebra } from '@traqula/algebra-transformations-1-2';

/**
 * @fileoverview Drops every BIND whose variable nothing above reads, and narrows every projection to the variables
 * read above it.
 *
 * Top-down, each operation learns which variables of its solutions the operations above read.
 * A BIND and a projection keep the multiplicity of their input, so neither changes what is read when it drops a
 * variable that is not.
 * A DISTINCT or REDUCED tells solutions apart by all their variables, so below it every variable is read
 * up to the next projection.
 * Nothing changes inside an EXISTS, whose pattern reads the solution it is evaluated for, or inside a SERVICE.
 */

/** The variables of the solutions of an operation that the operations above read: a set of names, or all. */
type ReadVariables = ReadonlySet<string> | 'all';

/**
 * Drop every BIND whose variable nothing above reads, and narrow every projection to the variables read above it.
 * @param c The context, with the binding analysis.
 * @param operation The operation, whose solutions are read whole.
 * @return The operation without unread variables.
 */
export function pushDownProjections(c: TransformationContext, operation: Algebra.Operation): Algebra.Operation {
  return pushDown(c, operation, 'all');
}

/**
 * Drop the unread BINDs and projected variables of an operation and its inputs.
 * @param c The context, with the binding analysis.
 * @param operation The operation.
 * @param readAbove The variables of its solutions that the operations above read.
 * @return The operation without unread variables.
 */
function pushDown(c: TransformationContext, operation: Algebra.Operation, readAbove: ReadVariables): Algebra.Operation {
  switch (operation.type) {
    case Algebra.Types.PROJECT:
      return pushDownIntoProject(c, operation, readAbove);
    case Algebra.Types.EXTEND:
      if (readAbove !== 'all' && !readAbove.has(operation.variable.value)) {
        return pushDown(c, operation.input, readAbove);
      }
      // A BIND that is read reads its expression, as a FILTER does: falls through.
    case Algebra.Types.FILTER:
    case Algebra.Types.ORDER_BY:
      return { ...operation, input: pushDown(c, operation.input, withEvaluatedReads(c, operation, readAbove)) };
    case Algebra.Types.SLICE:
    case Algebra.Types.FROM:
      return { ...operation, input: pushDown(c, operation.input, readAbove) };
    case Algebra.Types.DISTINCT:
    case Algebra.Types.REDUCED:
      return { ...operation, input: pushDown(c, operation.input, 'all') };
    case Algebra.Types.GRAPH:
      return { ...operation, input: pushDown(c, operation.input, withReads(readAbove, termVars(operation.name))) };
    case Algebra.Types.GROUP:
      return { ...operation, input: pushDown(c, operation.input, readByGroup(c, operation)) };
    case Algebra.Types.CONSTRUCT:
      return {
        ...operation,
        input: pushDown(c, operation.input, collectVariableNames(c.astTransformer, operation.template)),
      };
    case Algebra.Types.ASK:
      return { ...operation, input: pushDown(c, operation.input, new Set()) };
    case Algebra.Types.UNION:
      return { ...operation, input: operation.input.map(input => pushDown(c, input, readAbove)) };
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
 * Narrow a projection to the variables read above it, keeping one if none are, as SPARQL has no empty projection.
 * @param c The context, with the binding analysis.
 * @param project The projection.
 * @param readAbove The variables of its solutions that the operations above read.
 * @return The narrowed projection.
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
    ...project,
    variables,
    input: pushDown(c, project.input, new Set(variables.map(variable => variable.value))),
  };
}

/**
 * Push down into the operands of a join, each of which is read on the variables the others may bind.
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
  const scopes = operands.map(operand => new Set(cpMetaOf(c, operand).vRanges.keys()));
  return operands.map((operand, index) => pushDown(c, operand, withReads(
    readAboveOperands[index],
    unionSets(scopes.filter((_, otherIndex) => otherIndex !== index)),
  )));
}

/**
 * Get the variables that a GROUP reads of its input: its keys and the variables of its aggregates,
 * or all for an aggregate over the distinct solutions, such as `COUNT(DISTINCT *)`.
 * @param c The context, with the binding analysis.
 * @param group The grouping.
 * @return The variables it reads.
 */
function readByGroup(c: TransformationContext, group: Algebra.Group): ReadVariables {
  if (group.aggregates.some(aggregate =>
    aggregate.distinct && aggregate.expression.subType === Algebra.ExpressionTypes.WILDCARD)) {
    return 'all';
  }
  return withEvaluatedReads(c, group, new Set(group.variables.map(variable => variable.value)));
}

/**
 * Add the variables that the expressions of an operation read to those read above it.
 * @param c The context, with the binding analysis.
 * @param operation The operation, such as a FILTER.
 * @param readAbove The variables of its solutions that the operations above read.
 * @return The variables of its input that are read.
 */
function withEvaluatedReads(
  c: TransformationContext,
  operation: Algebra.Operation,
  readAbove: ReadVariables,
): ReadVariables {
  return withReads(readAbove, collectVariableNames(c.astTransformer, expressionsEvaluatedBy(operation)));
}

/**
 * Add the variables that an operation reads to those read above it.
 * @param readAbove The variables of its solutions that the operations above read.
 * @param reads The variables it reads.
 * @return The variables of its input that are read.
 */
function withReads(readAbove: ReadVariables, reads: ReadonlySet<string>): ReadVariables {
  return readAbove === 'all' ? 'all' : unionSets([ readAbove, reads ]);
}
