import type { MappingSource, TransformationContext } from '@comunica/utils-mapping';
import {
  collectVariableNames,
  cpMetaOf,
  freshVarGenerator,
  isMappingSource,
  isStableExpression,
  renameVariables,
  splitConjunction,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';

/**
 * An operation that reads data and binds each of its variables: a quad pattern, or a SOURCE operation.
 * GRAPH, SERVICE and paths are not flattened yet: a GRAPH sets the graph of the patterns within, a SILENT SERVICE gives
 * a solution when its endpoint fails, and a path can repeat or negate, which no conjunctive query expresses.
 */
export type Atom = Algebra.Pattern | MappingSource;

/**
 * A BIND, without its input.
 */
export type Bind = Pick<Algebra.Extend, 'variable' | 'expression'>;

/**
 * An operation as a conjunctive query: atoms, binds that compute variables from them, and conditions on both, all in
 * one scope, as the variables that projections hide are renamed apart.
 */
export interface ConjunctiveQuery {
  atoms: Atom[];
  /**
   * The binds in evaluation order: a bind only reads the variables of atoms and of earlier binds.
   */
  binds: Bind[];
  /**
   * The conjuncts of the filters.
   */
  conditions: Algebra.Expression[];
}

/**
 * Flatten an operation of joins, filters, binds, projections and DISTINCTs over atoms into a conjunctive query with the
 * same set of solutions, once restricted to the variables of the operation.
 * @param c The context, with the binding analysis.
 * @param operation The operation.
 * @return The conjunctive query, or undefined if the operation holds any other operation, an expression that may
 *   differ between evaluations or reads a variable out of scope, or a bind of a variable that is bound elsewhere too.
 */
export function toConjunctiveQuery(
  c: TransformationContext,
  operation: Algebra.Operation,
): ConjunctiveQuery | undefined {
  const coinHiddenVariable = freshVarGenerator(collectVariableNames(c.astTransformer, operation), 'hidden');

  function flatten(current: Algebra.Operation): ConjunctiveQuery | undefined {
    switch (current.type) {
      case Algebra.Types.JOIN:
        return conjoin(current.input.map(flatten));
      case Algebra.Types.BGP:
        return conjoin(current.patterns.map(flatten));
      case Algebra.Types.FILTER: {
        const { cVars } = cpMetaOf(c, current.input);
        const conditions = splitConjunction(current.expression)
          .filter(condition => !isBoundOfCertainVariable(condition, cVars));
        return readsOnlyVariablesInScope(c, current) ?
          conjoin([ flatten(current.input), { atoms: [], binds: [], conditions }]) :
          undefined;
      }
      case Algebra.Types.EXTEND: {
        const { variable, expression } = current;
        return readsOnlyVariablesInScope(c, current) ?
          conjoin([ flatten(current.input), { atoms: [], binds: [{ variable, expression }], conditions: []}]) :
          undefined;
      }
      case Algebra.Types.PROJECT: {
        const input = flatten(current.input);
        return input && hideVariables(input, current.variables);
      }
      // Only the set of solutions has to be the same
      case Algebra.Types.DISTINCT:
      case Algebra.Types.REDUCED:
        return flatten(current.input);
      default:
        return current.type === Algebra.Types.PATTERN || isMappingSource(current) ?
            { atoms: [ current ], binds: [], conditions: []} :
          undefined;
    }
  }

  function hideVariables(query: ConjunctiveQuery, visibleVariables: RDF.Variable[]): ConjunctiveQuery {
    const visibleNames = new Set(visibleVariables.map(variable => variable.value));
    const renames = new Map([ ...collectVariableNames(c.astTransformer, query) ]
      .filter(name => !visibleNames.has(name))
      .map(name => [ name, coinHiddenVariable().value ]));
    return renameVariables(c, query, renames);
  }

  const query = flatten(operation);
  return query && bindsOnlyUnboundVariables(c, query) ? query : undefined;
}

/**
 * Get the variables whose values some given ones determine in a conjunctive query: those of binds that read only
 * determined variables, and those that a bind of a determined variable copies.
 * @param c The context, with the transformer.
 * @param query The conjunctive query.
 * @param givenNames The variables whose values are given.
 * @return The determined variables, the given ones included.
 */
export function getDeterminedVariableNames(
  c: TransformationContext,
  query: ConjunctiveQuery,
  givenNames: string[],
): Set<string> {
  const determinedNames = new Set(givenNames);
  let previousSize: number;
  do {
    previousSize = determinedNames.size;
    for (const { variable, expression } of query.binds) {
      const readNames = collectVariableNames(c.astTransformer, expression);
      if ([ ...readNames ].every(name => determinedNames.has(name))) {
        determinedNames.add(variable.value);
      } else if (determinedNames.has(variable.value) && expression.subType === Algebra.ExpressionTypes.TERM &&
        expression.term.termType === 'Variable') {
        determinedNames.add(expression.term.value);
      }
    }
  } while (determinedNames.size > previousSize);
  return determinedNames;
}

/**
 * Join conjunctive queries, which share the variables of their joined operations only.
 * @param queries The conjunctive queries, or undefined for an operation that has none.
 * @return Their conjunction, or undefined if any is undefined.
 */
function conjoin(queries: (ConjunctiveQuery | undefined)[]): ConjunctiveQuery | undefined {
  if (!queries.every(query => query !== undefined)) {
    return undefined;
  }
  return {
    atoms: queries.flatMap(query => query.atoms),
    binds: queries.flatMap(query => query.binds),
    conditions: queries.flatMap(query => query.conditions),
  };
}

/**
 * Check if the expression of a filter or bind gives the same value wherever its solution ends up in a conjunctive
 * query: it is a function of its variables, which are in scope of its input, so they have the same value everywhere.
 * @param c The context, with the binding analysis.
 * @param reader The filter or bind.
 * @return If it does.
 */
function readsOnlyVariablesInScope(c: TransformationContext, reader: Algebra.Filter | Algebra.Extend): boolean {
  // The keys are the variables in scope. An empty range only adds that the input never binds one, so no other atom or
  // bind does, and it is unbound in the whole query too.
  const { vRanges } = cpMetaOf(c, reader.input);
  return isStableExpression(c, reader.expression) &&
    [ ...collectVariableNames(c.astTransformer, reader.expression) ].every(name => vRanges.has(name));
}

/**
 * Check that no atom or other bind binds the variable of a bind, so that a bind that leaves it unbound does so in the
 * whole conjunctive query.
 * @param c The context, with the binding analysis.
 * @param query The conjunctive query.
 * @return If none does.
 */
function bindsOnlyUnboundVariables(c: TransformationContext, query: ConjunctiveQuery): boolean {
  const atomNames = new Set(query.atoms.flatMap(atom => [ ...collectVariableNames(c.astTransformer, atom) ]));
  const bindNames = query.binds.map(bind => bind.variable.value);
  return new Set(bindNames).size === bindNames.length && !bindNames.some(name => atomNames.has(name));
}

/**
 * Check if a condition asks if a variable is bound that is bound in every solution, so that it always holds.
 * @param condition The condition.
 * @param certainNames The variables that are bound in every solution.
 * @return If it does.
 */
function isBoundOfCertainVariable(condition: Algebra.Expression, certainNames: ReadonlySet<string>): boolean {
  if (condition.subType !== Algebra.ExpressionTypes.OPERATOR || condition.operator !== 'bound') {
    return false;
  }
  const [ argument ] = condition.args;
  return argument.subType === Algebra.ExpressionTypes.TERM && certainNames.has(argument.term.value);
}
