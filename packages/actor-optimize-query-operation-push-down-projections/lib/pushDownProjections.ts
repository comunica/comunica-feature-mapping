import { algebraUtils } from '@comunica/utils-algebra';
import type { TransformationContext, VariableNaming } from '@comunica/utils-mapping';
import {
  collectVariableNames,
  cpMetaOf,
  createVariableNaming,
  expressionsEvaluatedBy,
  isSubsetOf,
  leaveExistencePatterns,
  termVars,
  unionSets,
  variablesReadByGroup,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';
import { forEveryNodeType } from '@traqula/core';

/**
 * @fileoverview Top-down, each operation tells its inputs which variables of their solutions it and the operations
 * above it read.
 * A BIND and a projection keep the multiplicity of their input, so neither changes what is read when it drops a
 * variable that is not.
 * A DISTINCT or REDUCED tells solutions apart by all their variables, so below it every variable is read
 * up to the next projection.
 * Nothing changes inside an EXISTS, whose pattern reads the solution it is evaluated for, or inside a SERVICE.
 */

/** The variables of the solutions of an operation that the operations above read: a set of names, or all. */
type ReadVariables = Set<string> | 'all';

/** The callback that tells the inputs of an operation what is read of them, before they are visited. */
interface InputReader<T> {
  preVisitor: (operation: T) => object;
}

/**
 * Drop every BIND whose variable nothing above reads, and narrow every projection to the variables read above it.
 * @param c The context, with the binding analysis.
 * @param operation The operation, whose solutions are read whole.
 * @return The operation without unread variables.
 */
export function pushDownProjections(c: TransformationContext, operation: Algebra.Operation): Algebra.Operation {
  // An operation that several operations hold is read on what any of them reads.
  const readAboveOf = new Map<Algebra.Operation, ReadVariables>([[ operation, 'all' ]]);
  const readAbove = (held: Algebra.Operation): ReadVariables => readAboveOf.get(held)!;
  const readInput = (input: Algebra.Operation, reads: ReadVariables): void => {
    const known = readAboveOf.get(input);
    readAboveOf.set(input, known === undefined || reads === 'all' ? reads : withReads(known, reads));
  };
  const readSingleInput = <T extends Algebra.Single>(reads: (single: T) => ReadVariables): InputReader<T> => ({
    preVisitor: (single: T) => {
      readInput(single.input, reads(single));
      return {};
    },
  });
  // A join also reads the variables that several of its operands may bind.
  const readOperands = <T extends Algebra.Multi>(reads: (join: T) => ReadVariables[]): InputReader<T> => ({
    preVisitor: (join: T) => {
      const shared = sharedVariables(c, join.input);
      const readByJoin = reads(join);
      for (const [ index, operand ] of join.input.entries()) {
        readInput(operand, withReads(readByJoin[index], shared));
      }
      return {};
    },
  });
  const isUnread = (extend: Algebra.Extend): boolean => {
    const readAboveExtend = readAbove(extend);
    return readAboveExtend !== 'all' && !readAboveExtend.has(extend.variable.value);
  };

  let variableNaming: VariableNaming | undefined;
  const narrowedVariables = new Map<Algebra.Operation, RDF.Variable[]>();
  /**
   * Narrow a projection to the variables read above it. As SPARQL has no empty projection, one of which nothing is read
   * keeps a variable its input never binds, or gets a new one.
   * @param project The projection.
   * @return The variables it keeps.
   */
  const narrowProjection = (project: Algebra.Project): RDF.Variable[] => {
    const readAboveProject = readAbove(project);
    if (readAboveProject === 'all') {
      return project.variables;
    }
    const read = project.variables.filter(variable => readAboveProject.has(variable.value));
    if (read.length > 0) {
      return read;
    }
    const { vRanges } = cpMetaOf(c, project.input);
    const unbound = project.variables.find(variable => vRanges.neverBinds(variable.value));
    if (unbound) {
      return [ unbound ];
    }
    variableNaming ??= createVariableNaming(operation);
    return [ variableNaming.coinExistenceVariable() ];
  };

  return c.astTransformer.transformNode<'unsafe', Algebra.Operation>(operation, forEveryNodeType(
    // An operation of another type reads every variable of its inputs.
    { preVisitor: (other: Algebra.Operation) => {
      for (const input of algebraUtils.getSubOperations(other)) {
        readInput(<Algebra.Operation> input, 'all');
      }
      return {};
    } },
    {
      [Algebra.Types.EXPRESSION]: leaveExistencePatterns,
      // A SERVICE is evaluated by its endpoint.
      [Algebra.Types.SERVICE]: { preVisitor: () => ({ continue: false }) },
      [Algebra.Types.PROJECT]: {
        preVisitor: (project: Algebra.Project) => {
          const variables = narrowProjection(project);
          narrowedVariables.set(project, variables);
          readInput(project.input, new Set(variables.map(variable => variable.value)));
          return {};
        },
        transform: (copy: Algebra.Project, original: Algebra.Operation) =>
          ({ ...copy, variables: narrowedVariables.get(original)! }),
      },
      [Algebra.Types.EXTEND]: {
        ...readSingleInput((extend: Algebra.Extend) => isUnread(extend) ?
          readAbove(extend) :
          withEvaluatedReads(c, extend, readAbove(extend))),
        transform: (copy: Algebra.Extend, original: Algebra.Operation) =>
          isUnread(<Algebra.Extend> original) ? copy.input : copy,
      },
      [Algebra.Types.FILTER]: readSingleInput((filter: Algebra.Filter) =>
        withEvaluatedReads(c, filter, readAbove(filter))),
      [Algebra.Types.ORDER_BY]: readSingleInput((orderBy: Algebra.OrderBy) =>
        withEvaluatedReads(c, orderBy, readAbove(orderBy))),
      [Algebra.Types.SLICE]: readSingleInput((slice: Algebra.Slice) => readAbove(slice)),
      [Algebra.Types.FROM]: readSingleInput((from: Algebra.From) => readAbove(from)),
      [Algebra.Types.DISTINCT]: readSingleInput(() => 'all'),
      [Algebra.Types.REDUCED]: readSingleInput(() => 'all'),
      [Algebra.Types.GRAPH]: readSingleInput((graph: Algebra.Graph) =>
        withReads(readAbove(graph), termVars(graph.name))),
      [Algebra.Types.GROUP]: readSingleInput((group: Algebra.Group) => readByGroup(c, group)),
      [Algebra.Types.CONSTRUCT]: readSingleInput((construct: Algebra.Construct) =>
        collectVariableNames(c.astTransformer, construct.template)),
      [Algebra.Types.ASK]: readSingleInput(() => new Set()),
      [Algebra.Types.UNION]: { preVisitor: (union: Algebra.Union) => {
        for (const input of union.input) {
          readInput(input, readAbove(union));
        }
        return {};
      } },
      [Algebra.Types.JOIN]: readOperands((join: Algebra.Join) => join.input.map(() => readAbove(join))),
      [Algebra.Types.LEFT_JOIN]: readOperands((leftJoin: Algebra.LeftJoin) => {
        const readByLeftJoin = withEvaluatedReads(c, leftJoin, readAbove(leftJoin));
        return [ readByLeftJoin, readByLeftJoin ];
      }),
      // The right operand only removes the solutions it is compatible with, which only reads their shared variables.
      [Algebra.Types.MINUS]: readOperands((minus: Algebra.Minus) => [ readAbove(minus), new Set() ]),
    },
  ));
}

/**
 * Get the variables that several operands of a join may bind, which the join reads.
 * @param c The context, with the binding analysis.
 * @param operands The operands.
 * @return The names of those variables.
 */
function sharedVariables(c: TransformationContext, operands: readonly Algebra.Operation[]): Set<string> {
  const seen = new Set<string>();
  const shared = new Set<string>();
  for (const operand of operands) {
    for (const name of cpMetaOf(c, operand).vRanges.keys()) {
      (seen.has(name) ? shared : seen).add(name);
    }
  }
  return shared;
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
function withReads(readAbove: ReadVariables, reads: Set<string>): ReadVariables {
  return readAbove === 'all' || isSubsetOf(reads, readAbove) ? readAbove : unionSets([ readAbove, reads ]);
}
