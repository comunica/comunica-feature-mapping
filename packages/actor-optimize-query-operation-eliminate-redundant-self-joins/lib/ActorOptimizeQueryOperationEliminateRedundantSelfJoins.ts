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
 * It drops each operand of a join that another operand implies, so its sources are read once less.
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
  Algebra.Types.EXTEND,
  Algebra.Types.FILTER,
  Algebra.Types.GRAPH,
  Algebra.Types.JOIN,
  Algebra.Types.LEFT_JOIN,
  Algebra.Types.MINUS,
  Algebra.Types.ORDER_BY,
  Algebra.Types.PROJECT,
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
    for (const input of algebraUtils.getSubOperations(current)) {
      visit(<Algebra.Operation> input, isInputSet);
    }
  };
  visit(operation, false);
  return joins;
}

/**
 * A variable of a dropped operand, and the term of another operand that it is bound to instead.
 */
type Substitute = [RDF.Variable, RDF.Term];

/**
 * Drop each operand of a join that another operand implies, bottom-up, and bind its other variables to their terms in
 * that operand.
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
   * Get the substitutes of an operand that another operand implies, given the variables it shares with the others.
   * @param query The conjunctive query of the operand, whose shared variables determine its other ones.
   * @param names The variables of the operand, which it binds in every solution.
   * @param sharedNames Those that the other operands bind too.
   * @param other The other operand.
   * @return The substitutes of the variables that are not shared, or undefined if the other operand does not imply it.
   */
  function getSubstitutes(
    query: ConjunctiveQuery,
    names: string[],
    sharedNames: Set<string>,
    other: Algebra.Operation,
  ): Substitute[] | undefined {
    // The other operand binds the shared variables, and the terms of the others, in every solution
    const otherCVars = cpMetaOf(c, other).cVars;
    const isCertain = (term: RDF.Term): boolean =>
      term.termType === 'Variable' ? otherCVars.has(term.value) : termIsStaticTerm(term);
    const otherQuery = conjunctiveQueryOf(other);
    if (![ ...sharedNames ].every(name => otherCVars.has(name)) || !otherQuery) {
      return;
    }
    const homomorphism = findHomomorphism(
      query,
      otherQuery,
      names.map(createVariable),
      [ ...sharedNames ].map(createVariable),
    );
    const substitutes = homomorphism && names
      .filter(name => !sharedNames.has(name))
      .map(name => <Substitute> [ createVariable(name), homomorphism.get(name) ]);
    return substitutes?.every(([ , term ]) => isCertain(term)) ? substitutes : undefined;
  }

  /**
   * Drop the redundant operands of a join, and bind their other variables over the remaining join.
   * An operand is redundant if the number of its solutions does not matter, it binds its variables in every solution,
   * the variables it shares with the other operands determine its other ones, and another operand implies it.
   * @param join The join.
   * @param isSet If the join only matters as a set.
   * @return The join without its redundant operands.
   */
  function withoutRedundantOperands(join: Algebra.Join, isSet: boolean): Algebra.Operation {
    let kept = join.input;
    // The substitutes of a later dropped operand go first, as an earlier one may read the variables they bind
    let substitutes: Substitute[] = [];
    for (const operand of join.input) {
      const { cVars, vRanges } = cpMetaOf(c, operand);
      const names = [ ...vRanges.keys() ];
      const query = conjunctiveQueryOf(operand);
      if ((!isSet && operand.type !== Algebra.Types.DISTINCT) || !names.every(name => cVars.has(name)) || !query) {
        continue;
      }
      const others = kept.filter(other => other !== operand);
      const otherNames = new Set(others.flatMap(other => [ ...cpMetaOf(c, other).vRanges.keys() ]));
      const sharedNames = new Set(names.filter(name => otherNames.has(name)));
      const determinedNames = getDeterminedVariableNames(query, sharedNames);
      if (!names.every(name => determinedNames.has(name))) {
        continue;
      }
      for (const other of others) {
        const operandSubstitutes = getSubstitutes(query, names, sharedNames, other);
        if (operandSubstitutes) {
          kept = others;
          substitutes = [ ...operandSubstitutes, ...substitutes ];
          break;
        }
      }
    }
    return substitutes.reduce<Algebra.Operation>(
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
