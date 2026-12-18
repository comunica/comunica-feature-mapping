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
  admitsTermSubstitution,
  collectVariableNames,
  cpMetaOf,
  createTransformationContext,
  expressionsEvaluatedBy,
  isStableExpression,
  isSubsetOf,
  leaveExistencePatterns,
  substituteTermInExpression,
  termIsStaticTerm,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';
import { someTermsNested } from 'rdf-terms';
import type { Bind, ConjunctiveQuery } from './ConjunctiveQuery';
import { getDeterminedVariableNames, toConjunctiveQuery } from './ConjunctiveQuery';
import type { Homomorphism } from './containment';
import { bindsReadFor, findHomomorphism, substitute } from './containment';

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
 * Check if the set of solutions of an operation only depends on the sets of solutions of its inputs: its type does,
 * its expressions are stable, and its construct template mints no blank nodes, which are fresh per solution.
 * @param c The context, with the transformer.
 * @param operation The operation.
 * @return If it does.
 */
function preservesSets(c: TransformationContext, operation: Algebra.Operation): boolean {
  return SET_PRESERVING_TYPES.has(operation.type) &&
    expressionsEvaluatedBy(operation).every(expression => isStableExpression(c, expression)) &&
    (operation.type !== Algebra.Types.CONSTRUCT ||
      !operation.template.some(quad => someTermsNested(quad, term => term.termType === 'BlankNode')));
}

/**
 * Get the joins whose solutions only matter as a set: those within a DISTINCT or REDUCED, through operations that
 * preserve sets.
 * @param c The context, with the transformer.
 * @param operation The operation.
 * @return The joins.
 */
function getJoinsOfSets(c: TransformationContext, operation: Algebra.Operation): Set<Algebra.Operation> {
  const joins = new Set<Algebra.Operation>();
  const visit = (current: Algebra.Operation, isSet: boolean): void => {
    const isInputSet = current.type === Algebra.Types.DISTINCT || current.type === Algebra.Types.REDUCED ||
      (isSet && preservesSets(c, current));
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
 * How a dropped operand binds the variables it does not share: to their images in the operand that implies it, or by
 * its own binds over those images.
 */
interface ISubstitutionPlan {
  query: ConjunctiveQuery;
  /**
   * The variables it shares with the other operands, which a homomorphism keeps.
   */
  sharedNames: Set<string>;
  /**
   * The variables bound to their images.
   */
  mappedNames: string[];
  /**
   * The binds that compute the other variables, in evaluation order, with the variables they read.
   */
  computedBinds: (Bind & { readNames: Set<string> })[];
}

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
  const joinsOfSets = getJoinsOfSets(c, operation);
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
  function planSubstitution(query: ConjunctiveQuery, names: string[], sharedNames: Set<string>):
  ISubstitutionPlan | undefined {
    // Its other variables are those of atoms, or of binds that the plan computes the same way
    if (!isSubsetOf(new Set(names), getDeterminedVariableNames(query, sharedNames))) {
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
        .map(bind => ({ ...bind, readNames: collectVariableNames(c.astTransformer, bind.expression) })),
    };
  }

  /**
   * Write the images of a homomorphism into the expression of a computed bind: a term as
   * {@link substituteTermInExpression} writes it, such as the text that `to-iri` inserts for an encoded part, and a
   * variable in place of the one it renames.
   * @param expression The expression of the bind.
   * @param homomorphism The homomorphism, whose terms {@link admitsTermSubstitution} admits in the expression.
   * @return The expression over the other operand.
   */
  function writeImages(expression: Algebra.Expression, homomorphism: Homomorphism): Algebra.Expression {
    const images = [ ...homomorphism ];
    // The terms go first, as a variable that renames another may be one that a term replaces
    const withTerms = images.filter(([ , image ]) => image.termType !== 'Variable')
      .reduce((written, [ name, term ]) => substituteTermInExpression(c, written, name, term, true), expression);
    return substitute(withTerms, new Map(images.filter(([ , image ]) => image.termType === 'Variable')));
  }

  /**
   * Get the binds that replace an operand that another operand implies.
   * @param plan How the operand binds its other variables once dropped.
   * @param other The other operand.
   * @return The binds of the variables that are not shared, or undefined if the other operand does not imply it.
   */
  function getSubstitutes(plan: ISubstitutionPlan, other: Algebra.Operation): Bind[] | undefined {
    const { query, sharedNames, mappedNames, computedBinds } = plan;
    const otherCVars = cpMetaOf(c, other).cVars;
    const otherQuery = conjunctiveQueryOf(other);
    if (!isSubsetOf(sharedNames, otherCVars) || !otherQuery) {
      return;
    }
    const computedNames = new Set(computedBinds.map(({ variable }) => variable.value));
    // An image is a term that the other operand binds in every solution, as the names it hides are its own
    const isAvailable = (image: RDF.Term): boolean => image.termType === 'Variable' ?
      otherCVars.has(image.value) :
      termIsStaticTerm(image);
    // A computed bind reads the images of mapped variables, written into it, and the variables of earlier ones
    const canCompute = ({ expression, readNames }: ISubstitutionPlan['computedBinds'][number], candidate: Homomorphism):
    boolean => [ ...readNames ].every((name) => {
      const image = candidate.get(name);
      return image === undefined ?
        computedNames.has(name) :
        isAvailable(image) &&
          (image.termType === 'Variable' || admitsTermSubstitution(c, expression, name, image, true));
    });
    const homomorphism = findHomomorphism(query, otherQuery, [ ...sharedNames ].map(createVariable), candidate =>
      mappedNames.every(name => isAvailable(candidate.get(name)!)) &&
      computedBinds.every(bind => canCompute(bind, candidate)));
    return homomorphism && [
      ...mappedNames.map(name => ({
        variable: createVariable(name),
        expression: c.AF.createTermExpression(homomorphism.get(name)!),
      })),
      ...computedBinds
        .map(({ variable, expression }) => ({ variable, expression: writeImages(expression, homomorphism) })),
    ];
  }

  /**
   * Drop the redundant operands of a join, and bind their other variables over the remaining join.
   * An operand is redundant if the number of its solutions does not matter, it binds the variables it shares with the
   * other operands in every solution, those determine its other ones, and another operand implies it.
   * @param join The join.
   * @param isSet If the join only matters as a set.
   * @return The join without its redundant operands.
   */
  function withoutRedundantOperands(join: Algebra.Join, isSet: boolean): Algebra.Operation {
    let kept = join.input;
    // The substitutes of a later dropped operand go first, as an earlier one may read the variables they bind
    let substitutes: Bind[] = [];
    for (const operand of join.input) {
      if (!isSet && operand.type !== Algebra.Types.DISTINCT) {
        continue;
      }
      const { cVars, vRanges } = cpMetaOf(c, operand);
      const names = [ ...vRanges.keys() ];
      const others = kept.filter(other => other !== operand);
      const otherNames = new Set(others.flatMap(other => [ ...cpMetaOf(c, other).vRanges.keys() ]));
      const sharedNames = new Set(names.filter(name => otherNames.has(name)));
      const query = isSubsetOf(sharedNames, cVars) ? conjunctiveQueryOf(operand) : undefined;
      const plan = query && planSubstitution(query, names, sharedNames);
      if (!plan) {
        continue;
      }
      for (const other of others) {
        const operandSubstitutes = getSubstitutes(plan, other);
        if (operandSubstitutes) {
          kept = others;
          substitutes = [ ...operandSubstitutes, ...substitutes ];
          break;
        }
      }
    }
    return substitutes.reduce<Algebra.Operation>(
      (input, { variable, expression }) => c.AF.createExtend(input, variable, expression),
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
