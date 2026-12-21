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
import type { AssertionView, ChainBind, TransformationContext } from '@comunica/utils-mapping';
import {
  admitsTermSubstitution,
  collectVariableNames,
  cpMetaOf,
  createTransformationContext,
  expressionsEvaluatedBy,
  isStableExpression,
  isSubsetOf,
  leaveExistencePatterns,
  replantExtends,
  substituteInExpression,
  termIsStaticTerm,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';
import { someTermsNested } from 'rdf-terms';
import type { Bind, ConjunctiveQuery } from './ConjunctiveQuery';
import { toConjunctiveQuery } from './ConjunctiveQuery';
import type { Homomorphism } from './containment';
import { bindsReadFor, findHomomorphism } from './containment';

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
 * The operations whose solutions, as a set, only depend on those of their inputs as sets: duplicates in an input change
 * the multiplicities of their solutions, never which solutions they give, and fewer duplicates never raise one.
 */
const DUPLICATE_INSENSITIVE_TYPES = new Set<string>([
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
 * Check if duplicates in the inputs of an operation only change the multiplicities of its solutions: its type is
 * duplicate-insensitive, its expressions are stable, and its construct template mints no blank nodes, which are fresh
 * per solution.
 * @param c The context, with the transformer.
 * @param operation The operation.
 * @return If they do.
 */
function isDuplicateInsensitive(c: TransformationContext, operation: Algebra.Operation): boolean {
  return DUPLICATE_INSENSITIVE_TYPES.has(operation.type) &&
    expressionsEvaluatedBy(operation).every(expression => isStableExpression(c, expression)) &&
    (operation.type !== Algebra.Types.CONSTRUCT ||
      !operation.template.some(quad => someTermsNested(quad, term => term.termType === 'BlankNode')));
}

/**
 * Get the joins whose duplicates are ignored: those within a DISTINCT or REDUCED, through duplicate-insensitive
 * operations. A DISTINCT drops duplicates, and a REDUCED may give each solution any multiplicity from one to the one it
 * has without the REDUCED (SPARQL 1.1, section 15.3.2), so a join may give fewer duplicates of the same solutions.
 * @param c The context, with the transformer.
 * @param operation The operation.
 * @return The joins.
 */
function getJoinsWithIgnoredDuplicates(c: TransformationContext, operation: Algebra.Operation):
Set<Algebra.Operation> {
  const joins = new Set<Algebra.Operation>();
  const visit = (current: Algebra.Operation, duplicatesIgnored: boolean): void => {
    if (duplicatesIgnored && current.type === Algebra.Types.JOIN) {
      joins.add(current);
    }
    const inputDuplicatesIgnored = current.type === Algebra.Types.DISTINCT ||
      current.type === Algebra.Types.REDUCED || (duplicatesIgnored && isDuplicateInsensitive(c, current));
    for (const input of algebraUtils.getSubOperations(current)) {
      visit(<Algebra.Operation> input, inputDuplicatesIgnored);
    }
  };
  visit(operation, false);
  return joins;
}

/**
 * How a dropped operand binds the variables it does not share: to their images in the operand that implies it, or by
 * its own binds over those images.
 */
interface IReplacementPlan {
  /**
   * The conjunctive query of the operand.
   */
  query: ConjunctiveQuery;
  /**
   * The variables it shares with the other operands, which a homomorphism maps onto themselves.
   */
  sharedNames: Set<string>;
  /**
   * The variables bound to their images.
   */
  mappedNames: string[];
  /**
   * The binds that compute the other variables, in evaluation order.
   */
  computedBinds: ComputedBind[];
}

/**
 * A bind that computes a variable of a dropped operand over the images of the variables it reads.
 */
type ComputedBind = Pick<ChainBind, 'variable' | 'expression' | 'reads'>;

/**
 * Drop each operand of a join that another operand implies, bottom-up, and bind its other variables to their images in
 * that operand, or compute them over those images.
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
  const joinsWithIgnoredDuplicates = getJoinsWithIgnoredDuplicates(c, operation);
  const conjunctiveQueries = new Map<Algebra.Operation, ConjunctiveQuery | undefined>();
  const conjunctiveQueryOf = (operand: Algebra.Operation): ConjunctiveQuery | undefined => {
    if (!conjunctiveQueries.has(operand)) {
      conjunctiveQueries.set(operand, toConjunctiveQuery(c, operand));
    }
    return conjunctiveQueries.get(operand);
  };

  /**
   * Plan how an operand binds its other variables once dropped, which does not depend on the operand that implies it.
   * @param query The conjunctive query of the operand.
   * @param names The variables of the operand.
   * @param sharedNames Those that the other operands bind too.
   * @return The plan, or undefined if the shared variables do not determine the others, or a bind would bind a
   *   variable that a projection hides.
   */
  function planReplacement(query: ConjunctiveQuery, names: string[], sharedNames: Set<string>):
  IReplacementPlan | undefined {
    // Its other variables are those of atoms, or of binds that the plan computes the same way
    if (!isSubsetOf(new Set(names), query.groups.namesDeterminedBy(sharedNames))) {
      return;
    }
    const mappedBinds = new Set(bindsReadFor(query, [ ...sharedNames ].map(createVariable)));
    const computedBinds = bindsReadFor(query, names.map(createVariable)).filter(bind => !mappedBinds.has(bind));
    const computedNames = new Set(computedBinds.map(({ variable }) => variable.value));
    // A bind of a variable that a projection hides would bind it in the join
    if (!isSubsetOf(computedNames, new Set(names))) {
      return;
    }
    return {
      query,
      sharedNames,
      mappedNames: names.filter(name => !sharedNames.has(name) && !computedNames.has(name)),
      computedBinds: computedBinds
        .map(bind => ({ ...bind, reads: collectVariableNames(c.astTransformer, bind.expression) })),
    };
  }

  /**
   * Substitute the images of a homomorphism into the expression of a computed bind, as an assertion is substituted into
   * an expression: a term such as the text that `to-iri` inserts for an encoded part, and a variable for another.
   * @param expression The expression of the bind.
   * @param homomorphism The homomorphism, whose terms {@link admitsTermSubstitution} admits in the expression.
   * @return The expression over the other operand.
   */
  function substituteImages(expression: Algebra.Expression, homomorphism: Homomorphism): Algebra.Expression {
    const imagesOfVariables: AssertionView = {
      resolve: ({ name, positions }) => positions.length === 0 ? homomorphism.get(name) : undefined,
      // An image is bound in every solution of the other operand
      bound: new Set(homomorphism.keys()),
    };
    return substituteInExpression(c, expression, imagesOfVariables, new Set());
  }

  /**
   * Get the binds that replace an operand that another operand implies.
   * @param plan How the operand binds its other variables once dropped.
   * @param other The other operand.
   * @return The binds of the variables that are not shared, or undefined if the other operand does not imply it.
   */
  function getReplacementBinds(plan: IReplacementPlan, other: Algebra.Operation): Bind[] | undefined {
    const { query, sharedNames, mappedNames, computedBinds } = plan;
    const otherCVars = cpMetaOf(c, other).cVars;
    const otherQuery = conjunctiveQueryOf(other);
    if (!isSubsetOf(sharedNames, otherCVars) || !otherQuery) {
      return;
    }
    // An image is available as a variable of its group that the other operand binds in every solution, as the names it
    // hides are its own, or as the constant that its group is
    const { groups } = otherQuery;
    const getAvailableTerm = (image: RDF.Term): RDF.Term | undefined => {
      if (image.termType !== 'Variable') {
        return termIsStaticTerm(image) ? image : undefined;
      }
      const group = groups.getGroup(image.value);
      const boundName = groups.valuesOf(group).find(name => otherCVars.has(name));
      return boundName === undefined ? groups.termOf(group) : createVariable(boundName);
    };
    // A computed bind reads the images of mapped variables, written into it, and the variables of earlier ones, which
    // the homomorphism does not map
    const canCompute = ({ expression, reads }: ComputedBind, candidate: Homomorphism): boolean =>
      [ ...reads ].filter(name => candidate.has(name)).every((name) => {
        const term = getAvailableTerm(candidate.get(name)!);
        return term && (term.termType === 'Variable' || admitsTermSubstitution(c, expression, name, term, true));
      });
    const homomorphism = findHomomorphism(query, otherQuery, [ ...sharedNames ].map(createVariable), candidate =>
      mappedNames.every(name => getAvailableTerm(candidate.get(name)!)) &&
      computedBinds.every(bind => canCompute(bind, candidate)));
    if (!homomorphism) {
      return;
    }
    // The images that no bind reads need not be available
    const availableImages = new Map([ ...homomorphism ].map(([ name, image ]) =>
      [ name, getAvailableTerm(image) ?? image ]));
    return [
      ...mappedNames.map(name => ({
        variable: createVariable(name),
        expression: c.AF.createTermExpression(availableImages.get(name)!),
      })),
      ...computedBinds
        .map(({ variable, expression }) => ({ variable, expression: substituteImages(expression, availableImages) })),
    ];
  }

  /**
   * Drop the redundant operands of a join, and bind their other variables over the remaining join, which keeps its
   * solutions and never raises their multiplicities. An operand is redundant if it is a DISTINCT or the duplicates of
   * the join are ignored, it binds the variables it shares with the other operands in every solution, those determine
   * its other ones, and another operand implies it.
   * @param join The join.
   * @param duplicatesIgnored If the duplicates of the join are ignored.
   * @return The join without its redundant operands.
   */
  function withoutRedundantOperands(join: Algebra.Join, duplicatesIgnored: boolean): Algebra.Operation {
    let kept = join.input;
    // The replacement binds of a later dropped operand go first, as an earlier one may read the variables they bind
    let replacementBinds: Bind[] = [];
    for (const operand of join.input) {
      if (!duplicatesIgnored && operand.type !== Algebra.Types.DISTINCT) {
        continue;
      }
      const { cVars, vRanges } = cpMetaOf(c, operand);
      const names = [ ...vRanges.keys() ];
      const others = kept.filter(other => other !== operand);
      const otherNames = new Set(others.flatMap(other => [ ...cpMetaOf(c, other).vRanges.keys() ]));
      const sharedNames = new Set(names.filter(name => otherNames.has(name)));
      const query = isSubsetOf(sharedNames, cVars) ? conjunctiveQueryOf(operand) : undefined;
      const plan = query && planReplacement(query, names, sharedNames);
      if (!plan) {
        continue;
      }
      for (const other of others) {
        const operandReplacementBinds = getReplacementBinds(plan, other);
        if (operandReplacementBinds) {
          kept = others;
          replacementBinds = [ ...operandReplacementBinds, ...replacementBinds ];
          break;
        }
      }
    }
    // The join keeps fewer operands, which withInputs does not tell apart from the same ones
    return replantExtends(c, { ...join, input: kept }, replacementBinds);
  }

  return c.astTransformer.transformNodeSpecific<'unsafe', Algebra.Operation>(
    operation,
    { [Algebra.Types.JOIN]: {
      transform: (join, original) => withoutRedundantOperands(join, joinsWithIgnoredDuplicates.has(original)),
    }},
    { [Algebra.Types.EXPRESSION]: { [Algebra.ExpressionTypes.EXISTENCE]: leaveExistencePatterns }},
  );
}
