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
import type { AssertionView, TransformationContext } from '@comunica/utils-mapping';
import {
  admitsTermSubstitution,
  collectVariableNames,
  cpMetaOf,
  createTransformationContext,
  expressionsEvaluatedBy,
  intersectSets,
  isStableExpression,
  isSubsetOf,
  leaveExistencePatterns,
  replantExtends,
  substituteInExpression,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';
import { someTermsNested } from 'rdf-terms';
import type { Bind, ConjunctiveQuery } from './ConjunctiveQuery';
import { toConjunctiveQuery } from './ConjunctiveQuery';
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
 * Drop each operand of a join that another operand implies, bottom-up, and bind its other variables to a constant or
 * variable of the group of that operand that they map onto, or compute them.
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
   * Get the binds that replace an operand that another operand implies: each variable that is not shared is bound to a
   * constant or variable of the group of the other operand that it maps onto, or computed by its own bind.
   * @param query The conjunctive query of the operand.
   * @param names The variables of the operand.
   * @param sharedNames Those that the other operands of the join bind too.
   * @param other The other operand.
   * @return The binds of the variables that are not shared, or undefined if the other operand does not imply it.
   */
  function getReplacementBinds(
    query: ConjunctiveQuery,
    names: Set<string>,
    sharedNames: Set<string>,
    other: Algebra.Operation,
  ): Bind[] | undefined {
    const otherCVars = cpMetaOf(c, other).cVars;
    const otherQuery = conjunctiveQueryOf(other);
    if (!isSubsetOf(sharedNames, otherCVars) || !otherQuery) {
      return;
    }
    const homomorphism = findHomomorphism(query, otherQuery, sharedNames);
    if (!homomorphism) {
      return;
    }
    // The join can read an image as the constant that it is, or as one of its variables: the representative of those
    // that the other operand binds in every solution, as the names that it hides are its own, or else the first one
    // that a replacement bind binds
    const { groups } = otherQuery;
    const boundGroups = groups.restrictedTo(otherCVars);
    const replacementBinds: Bind[] = [];
    const replacementVariables = new Map<number, RDF.Variable>();
    const getImage = (name: string): number => groups.resolveGroup(homomorphism.get(name)!);
    const getAvailableTerms = (name: string): RDF.Term[] => {
      const image = getImage(name);
      const representativeName = boundGroups.representativeOf(image);
      return [
        groups.knownTermOf(image),
        representativeName === undefined ? replacementVariables.get(image) : createVariable(representativeName),
      ].filter(term => term !== undefined);
    };
    const addReplacementBind = (variable: RDF.Variable, expression: Algebra.Expression): void => {
      replacementBinds.push({ variable, expression });
      const image = getImage(variable.value);
      if (!replacementVariables.has(image)) {
        replacementVariables.set(image, variable);
      }
    };

    const unavailableNames = new Set<string>();
    for (const name of names) {
      const [ term ] = getAvailableTerms(name);
      if (!term) {
        unavailableNames.add(name);
      } else if (!sharedNames.has(name)) {
        addReplacementBind(createVariable(name), c.AF.createTermExpression(term));
      }
    }
    // The binds are in evaluation order, so those of the variables that a bind reads are replaced before it
    for (const { variable, expression } of query.binds) {
      if (unavailableNames.delete(variable.value)) {
        const [ term ] = getAvailableTerms(variable.value);
        const replacement = term ?
          c.AF.createTermExpression(term) :
          substituteAvailableTerms(expression, otherCVars, getAvailableTerms);
        if (!replacement) {
          return;
        }
        addReplacementBind(variable, replacement);
      }
    }
    // A variable of an atom has no bind that computes it
    return unavailableNames.size === 0 ? replacementBinds : undefined;
  }

  /**
   * Substitute the variables that a bind of a dropped operand reads by terms that the join can read their images as, as
   * an assertion is substituted into an expression: by a term such as the text that `to-iri` inserts for an encoded
   * part, or by another variable.
   * @param expression The expression of the bind.
   * @param otherCVars The variables that the other operand binds in every solution, unlike those of a replacement bind,
   *   which an error leaves unbound.
   * @param getAvailableTerms Gets the terms that the join can read the image of a variable as.
   * @return The expression over the other operand, or undefined if the expression admits no available term for a
   *   variable.
   */
  function substituteAvailableTerms(
    expression: Algebra.Expression,
    otherCVars: ReadonlySet<string>,
    getAvailableTerms: (name: string) => RDF.Term[],
  ): Algebra.Expression | undefined {
    const substitution = new Map([ ...collectVariableNames(c.astTransformer, expression) ]
      .map(name => [ name, getAvailableTerms(name).find(term =>
        term.termType === 'Variable' || admitsTermSubstitution(c, expression, name, term, true)) ]));
    if ([ ...substitution.values() ].includes(undefined)) {
      return;
    }
    const assertions: AssertionView = {
      resolve: ({ name, positions }) => positions.length === 0 ? substitution.get(name) : undefined,
      bound: new Set([ ...substitution ]
        .filter(([ , term ]) => term?.termType !== 'Variable' || otherCVars.has(term.value))
        .map(([ name ]) => name)),
    };
    return substituteInExpression(c, expression, assertions, new Set());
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
      const names = new Set(vRanges.keys());
      const others = kept.filter(other => other !== operand);
      const otherNames = new Set(others.flatMap(other => [ ...cpMetaOf(c, other).vRanges.keys() ]));
      const sharedNames = intersectSets([ names, otherNames ]);
      const query = isSubsetOf(sharedNames, cVars) ? conjunctiveQueryOf(operand) : undefined;
      if (!query || !isSubsetOf(names, query.groups.namesDeterminedBy(sharedNames))) {
        continue;
      }
      for (const other of others) {
        const operandReplacementBinds = getReplacementBinds(query, names, sharedNames, other);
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
