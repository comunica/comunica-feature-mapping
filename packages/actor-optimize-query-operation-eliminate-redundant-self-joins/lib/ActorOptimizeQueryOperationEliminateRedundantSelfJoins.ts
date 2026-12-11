import type {
  IActionOptimizeQueryOperation,
  IActorOptimizeQueryOperationArgs,
  IActorOptimizeQueryOperationOutput,
} from '@comunica/bus-optimize-query-operation';
import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import { KeysInitQuery } from '@comunica/context-entries';
import type { IActorTest, TestResult } from '@comunica/core';
import { passTestVoid } from '@comunica/core';
import type { ComunicaDataFactory } from '@comunica/types';
import { AlgebraFactory, algebraUtils } from '@comunica/utils-algebra';
import type { TransformationContext } from '@comunica/utils-mapping';
import { cpMetaOf, createTransformationContext, leaveExistencePatterns } from '@comunica/utils-mapping';
import { Algebra } from '@traqula/algebra-transformations-1-2';
import type { ConjunctiveQuery } from './ConjunctiveQuery';
import { toConjunctiveQuery } from './ConjunctiveQuery';
import { isContainedIn } from './containment';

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
    if (!algebraUtils.hasOperationType(action.operation, [ Algebra.Types.DISTINCT ])) {
      return { operation: action.operation, context: action.context };
    }
    const dataFactory = action.context.getSafe(KeysInitQuery.dataFactory);
    const context = createTransformationContext(new AlgebraFactory(dataFactory));
    return {
      operation: eliminateRedundantSelfJoins(context, dataFactory, <Algebra.Operation> action.operation),
      context: action.context,
    };
  }
}

/**
 * Drop each DISTINCT operand of a join or BGP that another operand implies, bottom-up.
 * @param c The context, with the binding analysis.
 * @param dataFactory The factory to create variables with.
 * @param operation The operation.
 * @return The operation without redundant operands.
 */
export function eliminateRedundantSelfJoins(
  c: TransformationContext,
  dataFactory: ComunicaDataFactory,
  operation: Algebra.Operation,
): Algebra.Operation {
  const conjunctiveQueries = new Map<Algebra.Operation, ConjunctiveQuery | undefined>();
  const conjunctiveQueryOf = (operand: Algebra.Operation): ConjunctiveQuery | undefined => {
    if (!conjunctiveQueries.has(operand)) {
      conjunctiveQueries.set(operand, toConjunctiveQuery(c, operand));
    }
    return conjunctiveQueries.get(operand);
  };

  /**
   * Check if an operand of a join is redundant next to another one: it is a set, and the other operand certainly binds
   * the variables it certainly binds, to terms that it has a solution with.
   * The join of the other operand with it then has each solution of the join without it once.
   * @param operand The operand.
   * @param other The other operand.
   * @return If the operand is redundant.
   */
  function isImpliedBy(operand: Algebra.Operation, other: Algebra.Operation): boolean {
    if (operand.type !== Algebra.Types.DISTINCT) {
      return false;
    }
    const { cVars, vRanges } = cpMetaOf(c, operand);
    const otherCVars = cpMetaOf(c, other).cVars;
    const names = [ ...vRanges.keys() ];
    if (!names.every(name => cVars.has(name) && otherCVars.has(name))) {
      return false;
    }
    const query = conjunctiveQueryOf(operand);
    const otherQuery = conjunctiveQueryOf(other);
    return query !== undefined && otherQuery !== undefined &&
      isContainedIn(otherQuery, query, names.map(name => dataFactory.variable(name)));
  }

  function withoutRedundantOperands(operands: Algebra.Operation[]): Algebra.Operation[] {
    const kept = [ ...operands ];
    for (const operand of operands) {
      const index = kept.indexOf(operand);
      if (kept.some((other, otherIndex) => otherIndex !== index && isImpliedBy(operand, other))) {
        kept.splice(index, 1);
      }
    }
    return kept;
  }

  return c.astTransformer.transformNodeSpecific<'unsafe', Algebra.Operation>(
    operation,
    {
      [Algebra.Types.JOIN]: { transform: join => ({ ...join, input: withoutRedundantOperands(join.input) }) },
      [Algebra.Types.BGP]: { transform: bgp => ({
        ...bgp,
        patterns: <Algebra.Pattern[]> withoutRedundantOperands(bgp.patterns),
      }) },
    },
    {
      [Algebra.Types.EXPRESSION]: { [Algebra.ExpressionTypes.EXISTENCE]: leaveExistencePatterns },
    },
  );
}
