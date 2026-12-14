import type {
  IActionOptimizeQueryOperation,
  IActorOptimizeQueryOperationArgs,
  IActorOptimizeQueryOperationOutput,
} from '@comunica/bus-optimize-query-operation';
import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import { KeysInitQuery } from '@comunica/context-entries';
import type { IActorTest, TestResult } from '@comunica/core';
import { passTestVoid } from '@comunica/core';
import { AlgebraFactory, algebraUtils } from '@comunica/utils-algebra';
import type { TransformationContext } from '@comunica/utils-mapping';
import {
  cpMetaOf,
  createTransformationContext,
  leaveExistencePatterns,
  termIsStaticTerm,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';
import type { ConjunctiveQuery } from './ConjunctiveQuery';
import { getDeterminedVariableNames, toConjunctiveQuery } from './ConjunctiveQuery';
import { findHomomorphism } from './containment';

/**
 * A comunica Eliminate Redundant Self Joins Optimize Query Operation Actor.
 * It drops each DISTINCT operand of a join that another operand implies, so its sources are read once less.
 */
export class ActorOptimizeQueryOperationEliminateRedundantSelfJoins extends ActorOptimizeQueryOperation {
  public constructor(args: IActorOptimizeQueryOperationArgs) {
    super(args);
  }

  public async test(_action: IActionOptimizeQueryOperation): Promise<TestResult<IActorTest>> {
    return passTestVoid();
  }

  public async run(action: IActionOptimizeQueryOperation): Promise<IActorOptimizeQueryOperationOutput> {
    if (!algebraUtils.hasOperationType(action.operation, [ Algebra.Types.DISTINCT, Algebra.Types.REDUCED ])) {
      return { operation: action.operation, context: action.context };
    }

    const dataFactory = action.context.getSafe(KeysInitQuery.dataFactory);
    const context = createTransformationContext(new AlgebraFactory(dataFactory));

    return {
      operation: eliminateRedundantSelfJoins(
        context,
        name => dataFactory.variable(name),
        <Algebra.Operation> action.operation,
      ),
      context: action.context,
    };
  }
}

/**
 * The operations whose set of solutions only depends on the sets of solutions of their inputs.
 */
const SET_PRESERVING_TYPES = new Set<string>([
  Algebra.Types.CONSTRUCT,
  Algebra.Types.DISTINCT,
  Algebra.Types.EXTEND,
  Algebra.Types.FILTER,
  Algebra.Types.GRAPH,
  Algebra.Types.JOIN,
  Algebra.Types.LEFT_JOIN,
  Algebra.Types.MINUS,
  Algebra.Types.ORDER_BY,
  Algebra.Types.PROJECT,
  Algebra.Types.REDUCED,
  Algebra.Types.UNION,
]);

/**
 * Get the joins whose solutions only matter as a set: those within a DISTINCT or REDUCED, through operations that
 * preserve sets.
 * @param operation The operation.
 * @return The joins.
 */
function getJoinsOfSets(operation: Algebra.Operation): Set<Algebra.Operation> {
  const joins = new Set<Algebra.Operation>();
  const visit = (current: Algebra.Operation, isSet: boolean): void => {
    const isInputSet = current.type === Algebra.Types.DISTINCT || current.type === Algebra.Types.REDUCED ||
      (isSet && SET_PRESERVING_TYPES.has(current.type));
    if (isInputSet && current.type === Algebra.Types.JOIN) {
      joins.add(current);
    }
    for (const input of 'input' in current ? [ current.input ].flat() : []) {
      visit(input, isInputSet);
    }
  };
  visit(operation, false);
  return joins;
}

/**
 * Drop each operand of a join that another operand implies, bottom-up, and bind the variables that only it bound to
 * their terms in the other operand.
 * @param c The context, with the binding analysis.
 * @param createVariable Creates the variable of a name.
 * @param operation The operation.
 * @return The operation without redundant operands.
 */
function eliminateRedundantSelfJoins(
  c: TransformationContext,
  createVariable: (name: string) => RDF.Variable,
  operation: Algebra.Operation,
): Algebra.Operation {
  const joinsOfSets = getJoinsOfSets(operation);
  const conjunctiveQueries = new Map<Algebra.Operation, ConjunctiveQuery | undefined>();
  const conjunctiveQueryOf = (operand: Algebra.Operation): ConjunctiveQuery | undefined => {
    if (!conjunctiveQueries.has(operand)) {
      conjunctiveQueries.set(operand, toConjunctiveQuery(c, operand));
    }
    return conjunctiveQueries.get(operand);
  };

  /**
   * Get the terms of another operand that the variables of a redundant operand of a join have, besides those that
   * the other operands bind. The operand is redundant if it is a set, or the join only matters as a set, and:
   * - its variables are bound in every solution,
   * - the other operands only share variables with it that the other operand binds in every solution,
   * - those shared variables determine its other variables,
   * - and a homomorphism maps it into the other operand while keeping the shared variables, and its other variables
   *   onto variables that the other operand binds in every solution, or onto constants.
   * The join of the other operand with it then has each solution of the join without it once, with those terms bound.
   * @param operand The operand.
   * @param other The other operand.
   * @param others The other operands of the join.
   * @param isSet If the join only matters as a set.
   * @return The variables of the operand that the other operands do not bind, with their terms, or undefined if the
   *   operand is not redundant.
   */
  function getSubstitution(
    operand: Algebra.Operation,
    other: Algebra.Operation,
    others: Algebra.Operation[],
    isSet: boolean,
  ): [RDF.Variable, RDF.Term][] | undefined {
    if (!isSet && operand.type !== Algebra.Types.DISTINCT) {
      return;
    }
    const { cVars, vRanges } = cpMetaOf(c, operand);
    const otherCVars = cpMetaOf(c, other).cVars;
    const names = [ ...vRanges.keys() ];
    const sharedNames = names
      .filter(name => others.some(otherOperand => cpMetaOf(c, otherOperand).vRanges.has(name)));
    if (!names.every(name => cVars.has(name)) || !sharedNames.every(name => otherCVars.has(name))) {
      return;
    }
    const query = conjunctiveQueryOf(operand);
    const otherQuery = conjunctiveQueryOf(other);
    if (!query || !otherQuery) {
      return;
    }
    const determinedNames = getDeterminedVariableNames(c, query, sharedNames);
    if (!names.every(name => determinedNames.has(name))) {
      return;
    }
    const homomorphism = findHomomorphism(
      query,
      otherQuery,
      names.map(createVariable),
      sharedNames.map(createVariable),
    );
    if (!homomorphism) {
      return;
    }
    const substitution = names
      .filter(name => !sharedNames.includes(name))
      .map(name => <[RDF.Variable, RDF.Term]> [ createVariable(name), homomorphism.get(name) ]);
    return substitution.every(([ , term ]) => term.termType === 'Variable' ?
      otherCVars.has(term.value) :
      termIsStaticTerm(term)) ?
      substitution :
      undefined;
  }

  /**
   * Drop the redundant operands of a join, and bind their other variables over the remaining join.
   * @param join The join.
   * @param isSet If the join only matters as a set.
   * @return The join without its redundant operands.
   */
  function withoutRedundantOperands(join: Algebra.Join, isSet: boolean): Algebra.Operation {
    const kept = [ ...join.input ];
    // The binds of a later dropped operand go first, as an earlier one may read the variables they bind
    let substitution: [RDF.Variable, RDF.Term][] = [];
    for (const operand of join.input) {
      const others = kept.filter(other => other !== operand);
      for (const other of others) {
        const operandSubstitution = getSubstitution(operand, other, others, isSet);
        if (operandSubstitution) {
          kept.splice(kept.indexOf(operand), 1);
          substitution = [ ...operandSubstitution, ...substitution ];
          break;
        }
      }
    }
    return substitution.reduce<Algebra.Operation>(
      (input, [ variable, term ]) => c.AF.createExtend(input, variable, c.AF.createTermExpression(term)),
      { ...join, input: kept },
    );
  }

  return c.astTransformer.transformNodeSpecific<'unsafe', Algebra.Operation>(
    operation,
    { [Algebra.Types.JOIN]: {
      transform: (join, original) => withoutRedundantOperands(join, joinsOfSets.has(original)),
    }},
    { [Algebra.Types.EXPRESSION]: { [Algebra.ExpressionTypes.EXISTENCE]: leaveExistencePatterns }},
  );
}
