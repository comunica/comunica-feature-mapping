import type { ChainBind, MappingSource, TransformationContext } from '@comunica/utils-mapping';
import {
  BindingClusterSet,
  collectVariableNames,
  cpMetaOf,
  freshVarGenerator,
  getKnownBindings,
  isMappingSource,
  isStableExpression,
  renameVariables,
  sameTermOperands,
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
export type Bind = Pick<ChainBind, 'variable' | 'expression'>;

/**
 * An operation as a conjunctive query: atoms, binds that compute variables from them, and conditions on both, all in
 * one scope, as the variables that projections hide are renamed apart.
 */
export interface ConjunctiveQuery extends ConjunctiveQueryParts {
  /**
   * The groups of all of its variables that each solution binds to the same term. Each bind and condition reads the
   * representatives of the groups that its binds alone give, of which the binds of the other variables are copies.
   */
  groups: BindingClusterSet;
}

/**
 * The parts of a conjunctive query that the flattened operations give.
 */
interface ConjunctiveQueryParts {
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

  function flatten(current: Algebra.Operation): ConjunctiveQueryParts | undefined {
    switch (current.type) {
      case Algebra.Types.JOIN:
        return conjoin(current.input.map(flatten));
      case Algebra.Types.BGP:
        return conjoin(current.patterns.map(flatten));
      case Algebra.Types.FILTER:
        return readsOnlyVariablesInScope(c, current) ?
          conjoin([
            flatten(current.input),
            { atoms: [], binds: [], conditions: splitConjunction(current.expression) },
          ]) :
          undefined;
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

  function hideVariables(query: ConjunctiveQueryParts, visibleVariables: RDF.Variable[]): ConjunctiveQueryParts {
    const visibleNames = new Set(visibleVariables.map(variable => variable.value));
    const renames = new Map([ ...collectVariableNames(c.astTransformer, query) ]
      .filter(name => !visibleNames.has(name))
      .map(name => [ name, coinHiddenVariable().value ]));
    return renameVariables(c, query, renames);
  }

  const query = flatten(operation);
  if (!query || !bindsOnlyUnboundVariables(c, query)) {
    return undefined;
  }
  const groups = groupBoundVariables(c, query);
  const readQuery = readRepresentatives(c, query, groups);
  // The conditions only hold of its solutions, so that no variable is read as another one that they equate it with
  for (const condition of query.conditions) {
    const operands = sameTermOperands(condition);
    if (operands) {
      groups.equate(...operands);
    }
  }
  return groups.isContradictory ? undefined : { ...readQuery, groups };
}

/**
 * Group the variables that each solution of a conjunctive query binds to the same term, by its atoms and binds.
 * @param c The context, with the factory.
 * @param query The atoms and binds of the conjunctive query.
 * @return The groups, whose representatives are bound before the other variables of their group.
 */
function groupBoundVariables(c: TransformationContext, query: ConjunctiveQueryParts): BindingClusterSet {
  const groups = new BindingClusterSet(c);
  for (const atom of query.atoms) {
    const knownBindings = getKnownBindings(atom, c);
    for (const name of collectVariableNames(c.astTransformer, atom)) {
      groups.assertKnownBinding(name, knownBindings.get(name));
    }
  }
  for (const { variable, expression } of query.binds) {
    groups.bind(variable, expression);
  }
  return groups;
}

/**
 * Let each bind and condition of a conjunctive query read the representative of a group rather than another variable of
 * it, and copy it to the other variables: `BIND(?a AS ?b) BIND(UCASE(?b) AS ?c) BIND(UCASE(?a) AS ?d) FILTER(?d != 1)`
 * becomes `BIND(?a AS ?b) BIND(UCASE(?a) AS ?c) BIND(?c AS ?d) FILTER(?c != 1)`.
 * @param c The context, with the transformer.
 * @param query The conjunctive query.
 * @param groups The groups of its variables that are bound to the same term.
 * @return The conjunctive query that reads representatives only.
 */
function readRepresentatives(
  c: TransformationContext,
  query: ConjunctiveQueryParts,
  groups: BindingClusterSet,
): ConjunctiveQueryParts {
  const representativeNames = new Map(groups.groups().flatMap((group) => {
    const [ representativeName, ...otherNames ] = groups.valuesOf(group);
    return otherNames.map(name => [ name, representativeName ]);
  }));
  if (representativeNames.size === 0) {
    return query;
  }
  return {
    atoms: query.atoms,
    binds: query.binds.map(({ variable, expression }) => {
      const copied = representativeNames.has(variable.value) ? c.AF.createTermExpression(variable) : expression;
      return { variable, expression: renameVariables(c, copied, representativeNames) };
    }),
    conditions: query.conditions.map(condition => renameVariables(c, condition, representativeNames)),
  };
}

/**
 * Join conjunctive queries, which share the variables of their joined operations only.
 * @param queries The conjunctive queries, or undefined for an operation that has none.
 * @return Their conjunction, or undefined if any is undefined.
 */
function conjoin(queries: (ConjunctiveQueryParts | undefined)[]): ConjunctiveQueryParts | undefined {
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
function bindsOnlyUnboundVariables(c: TransformationContext, query: ConjunctiveQueryParts): boolean {
  const atomNames = new Set(query.atoms.flatMap(atom => [ ...collectVariableNames(c.astTransformer, atom) ]));
  const bindNames = query.binds.map(bind => bind.variable.value);
  return new Set(bindNames).size === bindNames.length && !bindNames.some(name => atomNames.has(name));
}
