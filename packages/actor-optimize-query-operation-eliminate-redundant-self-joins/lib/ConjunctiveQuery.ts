import type { MappingSource, TransformationContext } from '@comunica/utils-mapping';
import {
  collectVariableNames,
  cpMetaOf,
  freshVarGenerator,
  isMappingSource,
  isStableExpression,
  isSubsetOf,
  isVariableExpression,
  MAPPING_FUNCTIONS_OF_STRING_VALUES,
  operationTransformer,
  renameVariables,
  splitConjunction,
  stringValueSourceOf,
  variableOfBound,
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
        // A condition that a variable of the input is bound always holds
        const conditions = splitConjunction(current.expression).filter((condition) => {
          const boundName = variableOfBound(condition);
          return boundName === undefined || !cVars.has(boundName);
        });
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
 * The variables of a conjunctive query whose values some given ones determine.
 */
export interface DeterminedVariableNames {
  /**
   * The variables whose terms are determined.
   */
  terms: Set<string>;
  /**
   * The variables whose string values are determined, those whose terms are included.
   */
  stringValues: Set<string>;
}

/**
 * Get the variables whose values some given ones determine in a conjunctive query: the terms of binds over determined
 * terms, or over determined string values in a mapping function of string values, and what a determined bind copies,
 * or the string value of the only part of a mapping function that keeps it.
 * @param query The conjunctive query.
 * @param givenNames The variables whose terms are given.
 * @return The determined variables, the given ones included.
 */
export function getDeterminedVariableNames(query: ConjunctiveQuery, givenNames: Iterable<string>):
DeterminedVariableNames {
  const terms = new Set(givenNames);
  const stringValues = new Set(givenNames);
  const determineTerm = (name: string): void => {
    terms.add(name);
    stringValues.add(name);
  };
  const isTermDetermined = (expression: Algebra.Expression): boolean => {
    if (expression.subType === Algebra.ExpressionTypes.NAMED &&
      MAPPING_FUNCTIONS_OF_STRING_VALUES.has(expression.name.value)) {
      return expression.args.every(argument => isVariableExpression(argument) ?
        stringValues.has(argument.term.value) :
        isTermDetermined(argument));
    }
    if (expression.subType === Algebra.ExpressionTypes.NAMED ||
      expression.subType === Algebra.ExpressionTypes.OPERATOR) {
      return expression.args.every(isTermDetermined);
    }
    return isSubsetOf(collectVariableNames(operationTransformer, expression), terms);
  };

  let previousSize: number;
  do {
    previousSize = terms.size + stringValues.size;
    for (const { variable, expression } of query.binds) {
      if (isTermDetermined(expression)) {
        determineTerm(variable.value);
      }
      const source = stringValueSourceOf(expression);
      if (source !== undefined && stringValues.has(variable.value)) {
        stringValues.add(source);
      }
      if (isVariableExpression(expression) && terms.has(variable.value)) {
        determineTerm(expression.term.value);
      }
    }
  } while (terms.size + stringValues.size > previousSize);
  return { terms, stringValues };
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
