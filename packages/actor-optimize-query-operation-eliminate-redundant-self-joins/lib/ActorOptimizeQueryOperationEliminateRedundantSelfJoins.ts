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
  collectVariableNames,
  cpMetaOf,
  createTransformationContext,
  isSubsetOf,
  leaveExistencePatterns,
  termIsStaticTerm,
  termReadVariableNames,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';
import type { ConjunctiveQuery } from './ConjunctiveQuery';
import { getDeterminedVariableNames, toConjunctiveQuery } from './ConjunctiveQuery';
import { bindsReadFor, findHomomorphism, substitute } from './containment';
import type { JoinContext } from './joinContexts';
import { getJoinContexts } from './joinContexts';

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
 * A variable of a dropped operand, and the expression over another operand that it is bound to instead.
 */
type Substitute = [RDF.Variable, Algebra.Expression];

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
  const joinContexts = getJoinContexts(c, operation);
  const conjunctiveQueries = new Map<Algebra.Operation, ConjunctiveQuery | undefined>();
  const conjunctiveQueryOf = (operand: Algebra.Operation): ConjunctiveQuery | undefined => {
    if (!conjunctiveQueries.has(operand)) {
      conjunctiveQueries.set(operand, toConjunctiveQuery(c, operand));
    }
    return conjunctiveQueries.get(operand);
  };

  /**
   * Get the substitutes of an operand that another operand implies, given the variables it shares with the others.
   * Its other variables map onto terms of the other operand, or are computed by its binds over those terms.
   * @param query The conjunctive query of the operand, whose shared variables determine its other ones.
   * @param names The variables of the operand.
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
    const otherCVars = cpMetaOf(c, other).cVars;
    const otherQuery = conjunctiveQueryOf(other);
    if (![ ...sharedNames ].every(name => otherCVars.has(name)) || !otherQuery) {
      return;
    }
    const keptVariables = [ ...sharedNames ].map(createVariable);
    const mappedBinds = new Set(bindsReadFor(query, keptVariables));
    const computedBinds = bindsReadFor(query, names.map(createVariable)).filter(bind => !mappedBinds.has(bind));
    const computedNames = new Set(computedBinds.map(({ variable }) => variable.value));
    // A bind of a variable that a projection hides would bind it in the join
    if (!isSubsetOf(computedNames, new Set(names))) {
      return;
    }
    const mappedNames = names.filter(name => !sharedNames.has(name) && !computedNames.has(name));
    // A substitute reads terms that the other operand binds in every solution, or earlier substitutes
    const isAvailable = (term: RDF.Term): boolean => term.termType === 'Variable' ?
      otherCVars.has(term.value) || computedNames.has(term.value) :
      termIsStaticTerm(term);
    const homomorphism = findHomomorphism(query, otherQuery, keptVariables, candidate =>
      mappedNames.every(name => isAvailable(candidate.get(name)!)) &&
      computedBinds.every(({ expression }) => [ ...collectVariableNames(c.astTransformer, expression) ]
        .every(name => isAvailable(candidate.get(name) ?? createVariable(name)))));
    return homomorphism && [
      ...mappedNames.map(name => <Substitute> [
        createVariable(name),
        c.AF.createTermExpression(homomorphism.get(name)!),
      ]),
      ...computedBinds
        .map(({ variable, expression }) => <Substitute> [ variable, substitute(expression, homomorphism) ]),
    ];
  }

  /**
   * Drop the redundant operands of a join, and bind their other variables over the remaining join.
   * An operand is redundant if the number of its solutions does not matter, it binds the variables it shares with the
   * other operands in every solution, those determine its other ones, and another operand implies it.
   * @param join The join.
   * @param context What the operations around the join make of its solutions.
   * @return The join without its redundant operands.
   */
  function withoutRedundantOperands(join: Algebra.Join, context: JoinContext): Algebra.Operation {
    const { isSet, termReadNames } = context;
    let kept = join.input;
    // The substitutes of a later dropped operand go first, as an earlier one may read the variables they bind
    let substitutes: Substitute[] = [];
    for (const operand of join.input) {
      const query = conjunctiveQueryOf(operand);
      if ((!isSet && operand.type !== Algebra.Types.DISTINCT) || !query) {
        continue;
      }
      const { cVars, vRanges } = cpMetaOf(c, operand);
      const names = [ ...vRanges.keys() ];
      const others = kept.filter(other => other !== operand);
      const otherNames = new Set(others.flatMap(other => [ ...cpMetaOf(c, other).vRanges.keys() ]));
      const sharedNames = new Set(names.filter(name => otherNames.has(name)));
      // A variable of which only the string value is determined can have other terms with that string value. It may
      // only be substituted if nothing reads more than its string value, and only the set of solutions matters.
      const { terms, stringValues } = getDeterminedVariableNames(query, sharedNames);
      const operandTermReadNames = new Set([ ...query.binds.map(({ expression }) => expression), ...query.conditions ]
        .flatMap(expression => [ ...termReadVariableNames(expression) ]));
      const isDetermined = (name: string): boolean => terms.has(name) || (isSet && stringValues.has(name) &&
        termReadNames !== undefined && !termReadNames.has(name) && !operandTermReadNames.has(name));
      if (!isSubsetOf(sharedNames, cVars) || !names.every(isDetermined)) {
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
      (input, [ variable, expression ]) => c.AF.createExtend(input, variable, expression),
      { ...join, input: kept },
    );
  }

  return c.astTransformer.transformNodeSpecific<'unsafe', Algebra.Operation>(
    operation,
    { [Algebra.Types.JOIN]: {
      transform: (join, original) => withoutRedundantOperands(join, joinContexts.get(original)!),
    }},
    { [Algebra.Types.EXPRESSION]: { [Algebra.ExpressionTypes.EXISTENCE]: leaveExistencePatterns }},
  );
}
