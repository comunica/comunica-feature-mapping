import type { MediatorFunctionFactory, MediatorFunctionFactoryUnsafe } from '@comunica/bus-function-factory';
import type {
  IActionOptimizeQueryOperation,
  IActorOptimizeQueryOperationArgs,
  IActorOptimizeQueryOperationOutput,
} from '@comunica/bus-optimize-query-operation';
import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import { KeysInitQuery } from '@comunica/context-entries';
import type { IActorTest, TestResult } from '@comunica/core';
import { passTestVoid } from '@comunica/core';
import { AlgebraFactory } from '@comunica/utils-algebra';
import type { RangeContext } from '@comunica/utils-mapping';
import {
  booleanConstantOf,
  cpMetaOf,
  createBooleanExpression,
  createCallShapeDescriber,
  createTransformationContext,
  isShapedExpressionFunction,
  leaveExistencePatterns,
  operationTransformer,
  querySolutionModifiersOf,
  resolveCalledFunctions,
  rewriteExistenceExpressionsOf,
  splitConjunction,
} from '@comunica/utils-mapping';
import { Algebra } from '@traqula/algebra-transformations-1-2';
import { forEveryNodeType } from '@traqula/core';

/**
 * A comunica Prune Empty Operations Optimize Query Operation Actor.
 * It replaces every operation without solutions by the union without operands, bottom-up, so nothing below it is
 * evaluated. An operation that certainly binds a variable to no term, a FILTER(FALSE), a JOIN with an empty operand, a
 * VALUES without rows, and an operation over a single empty input are empty. A UNION drops its empty operands and its
 * constructs of an empty pattern, of which it keeps one if it has nothing else, so that it still gives quads. A MINUS
 * or OPTIONAL with an empty operand or a false condition becomes its left operand, and EXISTS of an empty pattern
 * becomes false. A GROUP is kept, as an aggregate over nothing gives one solution, and so are the solution modifiers of
 * the query, whose variables are its answer.
 *
 * A variable is bound to no term where it must be two terms at once: an IRI and a literal, or terms of two shapes of
 * which the equation has no solution, such as IRIs of the templates `http://ex.org/stop/{id}` and
 * `http://ex.org/route/{id}`. The functions that construct terms declare those shapes.
 * A FILTER is empty too if it asks two expressions to be the same term while they never are, such as a `sameTerm` of
 * a constant with a call whose shape it does not fit.
 */
export class ActorOptimizeQueryOperationPruneEmptyOperations extends ActorOptimizeQueryOperation {
  public readonly mediatorFunctionFactory: MediatorFunctionFactory;

  public constructor(args: IActorOptimizeQueryOperationPruneEmptyOperationsArgs) {
    super(args);
    this.mediatorFunctionFactory = <MediatorFunctionFactory> args.mediatorFunctionFactory;
  }

  public async test(_action: IActionOptimizeQueryOperation): Promise<TestResult<IActorTest>> {
    return passTestVoid();
  }

  public async run(action: IActionOptimizeQueryOperation): Promise<IActorOptimizeQueryOperationOutput> {
    const { context } = action;
    const algebraFactory = new AlgebraFactory(context.getSafe(KeysInitQuery.dataFactory));
    const operation = <Algebra.Operation> action.operation;
    // The functions that declare the shape of the terms they construct, so that terms of two shapes are told apart
    const shapedFunctions = await resolveCalledFunctions(
      [ operation ],
      async functionName => (await this.mediatorFunctionFactory.mediateTestable({ functionName, context })).get(),
      isShapedExpressionFunction,
    );
    // What an operation binds is computed, and cached, in the context of the binding analysis.
    const rangeContext =
      createTransformationContext(algebraFactory, createCallShapeDescriber(shapedFunctions, algebraFactory));
    return { operation: pruneEmptyOperations(rangeContext, algebraFactory, operation), context };
  }
}

export interface IActorOptimizeQueryOperationPruneEmptyOperationsArgs extends IActorOptimizeQueryOperationArgs {
  /**
   * The mediator to get the functions that the operation calls with, which declare the shape of the terms they
   * construct.
   */
  mediatorFunctionFactory: MediatorFunctionFactoryUnsafe;
}

/**
 * Replace every operation without solutions by the union without operands, bottom-up.
 * @param rangeContext The context of the binding analysis, with the solution of the EXISTS the operation is in.
 * @param algebraFactory The factory to create operations with.
 * @param operation The operation.
 * @return The pruned operation.
 */
function pruneEmptyOperations(
  rangeContext: RangeContext,
  algebraFactory: AlgebraFactory,
  operation: Algebra.Operation,
): Algebra.Operation {
  const sealed = querySolutionModifiersOf(rangeContext, operation);
  const empty = (): Algebra.Operation => algebraFactory.createUnion([]);

  /**
   * Create the callback that prunes an operation, once its operands and the patterns of its EXISTS are pruned.
   * @param rule Prunes the operation if what it binds does not.
   * @return The callback.
   */
  function pruneBy<T extends Algebra.Operation>(
    rule: (operation: T, original: Algebra.Operation) => Algebra.Operation,
  ): { transform: typeof rule } {
    return { transform: (copy, original) => {
      // The copy is new, so the patterns of its EXISTS are pruned in place, each in the solution it is evaluated for.
      const pruned = rewriteExistenceExpressionsOf(rangeContext, copy, (scoped, existence) => {
        const pattern = pruneEmptyOperations(scoped, algebraFactory, existence.input);
        return isEmpty(pattern) ?
          createBooleanExpression({ AF: algebraFactory }, existence.not) :
            { ...existence, input: pattern };
      });
      return !sealed.has(original) && certainlyBindsUnbindableVariable(rangeContext, pruned) ?
        empty() :
        rule(pruned, original);
    } };
  }

  const absorb = (
    single: Algebra.Operation & Algebra.Single,
    original: Algebra.Operation,
  ): Algebra.Operation => !sealed.has(original) && isEmpty(single.input) ? empty() : single;

  const absorbEmptyInput = pruneBy(absorb);

  return operationTransformer.transformNodeSpecific<'unsafe', Algebra.Operation>(
    operation,
    forEveryNodeType(pruneBy(unchanged => unchanged), {
      // A pattern is no operand of its BGP, which is checked instead, and an expression, or the wildcard of `COUNT(*)`
      // in it, is no operation.
      [Algebra.Types.PATTERN]: {},
      [Algebra.Types.EXPRESSION]: {},
      wildcard: {},
      [Algebra.Types.JOIN]: pruneBy((join: Algebra.Join) => join.input.some(isEmpty) ? empty() : join),
      [Algebra.Types.UNION]: pruneBy((union: Algebra.Union) => {
        const nonEmpty = union.input.filter(branch => !isEmpty(branch) && !constructsNothing(branch));
        if (nonEmpty.length === union.input.length) {
          return union;
        }
        // Comunica gives bindings for a union without operands, so a union of quads keeps a construct
        const branches = nonEmpty.length > 0 ? nonEmpty : union.input.filter(constructsNothing).slice(0, 1);
        return branches.length === 1 ? branches[0] : { ...union, input: branches };
      }),
      [Algebra.Types.FILTER]: pruneBy((filter: Algebra.Filter, original) =>
        isEmpty(filter) || equatesDisjointTerms(rangeContext, filter) ? empty() : absorb(filter, original)),
      // A SERVICE sends its pattern to its endpoint as SPARQL, which has no empty union, so the pattern is kept.
      // A SILENT service whose endpoint fails gives one empty solution, whatever its pattern.
      [Algebra.Types.SERVICE]: {
        ...pruneBy((service: Algebra.Service, original) => service.silent ? service : absorb(service, original)),
        preVisitor: () => ({ continue: false }),
      },
      [Algebra.Types.PROJECT]: absorbEmptyInput,
      [Algebra.Types.EXTEND]: absorbEmptyInput,
      [Algebra.Types.FROM]: absorbEmptyInput,
      [Algebra.Types.DISTINCT]: absorbEmptyInput,
      [Algebra.Types.REDUCED]: absorbEmptyInput,
      [Algebra.Types.SLICE]: absorbEmptyInput,
      [Algebra.Types.GRAPH]: absorbEmptyInput,
      [Algebra.Types.ORDER_BY]: absorbEmptyInput,
      [Algebra.Types.MINUS]: pruneBy((minus: Algebra.Minus) => minus.input.some(isEmpty) ? minus.input[0] : minus),
      [Algebra.Types.LEFT_JOIN]: pruneBy((leftJoin: Algebra.LeftJoin) => leftJoin.input.some(isEmpty) ||
    booleanConstantOf(leftJoin.expression) === false ?
        leftJoin.input[0] :
        leftJoin),
      [Algebra.Types.VALUES]: pruneBy((values: Algebra.Values) => values.bindings.length === 0 ? empty() : values),
    }),
    {
      [Algebra.Types.EXPRESSION]: { [Algebra.ExpressionTypes.EXISTENCE]: leaveExistencePatterns },
    },
  );
}

/**
 * Check if an operation certainly binds a variable to no term, which no solution can do.
 * @param rangeContext The context of the binding analysis.
 * @param operation The operation, whose operands are pruned.
 * @return If it has no solutions.
 */
function certainlyBindsUnbindableVariable(rangeContext: RangeContext, operation: Algebra.Operation): boolean {
  const { cVars, vRanges } = cpMetaOf(rangeContext, operation);
  return [ ...cVars ].some(name => vRanges.neverBinds(name));
}

/**
 * Check if the condition of a filter asks two expressions to be the same term, while the terms they give never are:
 * `sameTerm(to-iri(base, "iri", "http://ex.org/person/", ?id), <http://ex.org/city/Ghent>)` never holds, as that IRI
 * does not fit the shape that to-iri declares. A pushed-down assertion leaves such a condition on a call.
 * @param rangeContext The context of the binding analysis, which gives the terms an expression can give.
 * @param filter The filter, whose input is pruned.
 * @return If a conjunct of its condition never holds.
 */
function equatesDisjointTerms(rangeContext: RangeContext, filter: Algebra.Filter): boolean {
  const input = cpMetaOf(rangeContext, filter.input);
  return splitConjunction(filter.expression).some((conjunct) => {
    if (conjunct.subType !== Algebra.ExpressionTypes.OPERATOR || conjunct.operator !== 'sameterm') {
      return false;
    }
    const [ leftRange, rightRange ] = conjunct.args
      .map(argument => rangeContext.expressionRange(rangeContext, argument, input));
    return leftRange.meet(rightRange).size === 0;
  });
}

/**
 * Check if an operation is a construct of an empty pattern, which gives no quads.
 * @param operation The operation.
 * @return If it is one.
 */
function constructsNothing(operation: Algebra.Operation): boolean {
  return operation.type === Algebra.Types.CONSTRUCT && isEmpty(operation.input);
}

/**
 * Check if an operation has no solutions by construction: a FILTER(FALSE), or a union without operands.
 * @param operation The operation.
 * @return If it is either.
 */
function isEmpty(operation: Algebra.Operation): boolean {
  return (operation.type === Algebra.Types.FILTER && booleanConstantOf(operation.expression) === false) ||
    (operation.type === Algebra.Types.UNION && operation.input.length === 0);
}
