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
      // A BGP holds the operations that views unfold its patterns into, until it becomes a join
      case Algebra.Types.BGP:
        return conjoin(current.patterns.map(flatten));
      case Algebra.Types.PATTERN:
        return { atoms: [ current ], binds: [], conditions: []};
      case Algebra.Types.FILTER: {
        const input = readsOnlyVariablesInScope(c, current.expression, current.input) ?
          flatten(current.input) :
          undefined;
        return input && { ...input, conditions: [ ...input.conditions, ...splitConjunction(current.expression) ]};
      }
      case Algebra.Types.EXTEND: {
        const input = readsOnlyVariablesInScope(c, current.expression, current.input) ?
          flatten(current.input) :
          undefined;
        const { variable, expression } = current;
        return input && { ...input, binds: [ ...input.binds, { variable, expression }]};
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
        return isMappingSource(current) ? { atoms: [ current ], binds: [], conditions: []} : undefined;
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
 * Check if an expression gives the same value wherever the solution of its input ends up in a conjunctive query: it is
 * a function of its variables, which are in scope of its input, so their value is the same in the whole query.
 * @param c The context, with the binding analysis.
 * @param expression The expression of a filter or bind.
 * @param input The input of the filter or bind.
 * @return If it is.
 */
function readsOnlyVariablesInScope(
  c: TransformationContext,
  expression: Algebra.Expression,
  input: Algebra.Operation,
): boolean {
  const { vRanges } = cpMetaOf(c, input);
  return isStableExpression(c, expression) &&
    [ ...collectVariableNames(c.astTransformer, expression) ].every(name => vRanges.has(name));
}

/**
 * Check that no atom or other bind binds the variable of a bind, so that a bind that leaves it unbound does so in the
 * whole conjunctive query.
 * @param c The context, with the binding analysis.
 * @param query The conjunctive query.
 * @return If none does.
 */
function bindsOnlyUnboundVariables(c: TransformationContext, query: ConjunctiveQuery): boolean {
  const boundNames = [
    ...query.atoms.flatMap(atom => [ ...collectVariableNames(c.astTransformer, atom) ]),
    ...query.binds.map(bind => bind.variable.value),
  ];
  return query.binds.every(bind => boundNames.filter(name => name === bind.variable.value).length === 1);
}
