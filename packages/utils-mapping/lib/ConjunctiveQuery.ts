import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';
import type { MappingSource } from './Algebra';
import { isMappingSource } from './Algebra';
import type { TransformationContext } from './cpVars';
import {
  collectVariableNames,
  cpMetaOf,
  freshVarGenerator,
  isStableExpression,
  operationTransformer,
  renameVariables,
  splitConjunction,
} from './cpVars';

/**
 * An operation that reads data: a quad pattern, which binds each of its variables, or a SOURCE operation, which can
 * leave a reference unbound.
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
 * @param usedNames The variable names that the variables hidden by projections are renamed apart from.
 * @return The conjunctive query, or undefined if the operation holds any other operation, an expression that may
 *   differ between evaluations or reads a variable out of scope, a bind of a variable that is bound elsewhere too, or a
 *   join on a variable that an operand can leave unbound.
 */
export function toConjunctiveQuery(
  c: TransformationContext,
  operation: Algebra.Operation,
  usedNames: ReadonlySet<string> = collectVariableNames(c.astTransformer, operation),
): ConjunctiveQuery | undefined {
  const coinHiddenVariable = freshVarGenerator(new Set(usedNames), 'hidden');

  function flatten(current: Algebra.Operation): ConjunctiveQuery | undefined {
    switch (current.type) {
      case Algebra.Types.JOIN:
        return joinsOnCertainVariables(c, current.input) ? conjoin(current.input.map(flatten)) : undefined;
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
 * Check that the operands of a join certainly bind the variables they share, so that they join on equal values, as a
 * SOURCE can leave a variable unbound, which SPARQL joins with any value.
 * @param c The context, with the binding analysis.
 * @param operands The operands of the join.
 * @return If they do.
 */
function joinsOnCertainVariables(c: TransformationContext, operands: Algebra.Operation[]): boolean {
  const metas = operands.map(operand => cpMetaOf(c, operand));
  return metas.every((meta, index) => [ ...meta.vRanges.keys() ].every(name => meta.cVars.has(name) ||
    metas.every((other, otherIndex) => otherIndex === index || !other.vRanges.has(name))));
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
 * Get the binds of a conjunctive query whose variables are distinguished, or read by its conditions or by such binds.
 * Another bind gives a variable that nothing reads, so leaving it out keeps the solutions on the distinguished ones.
 * @param query The conjunctive query.
 * @param distinguishedVariables The variables its solutions are restricted to.
 * @return The binds, in evaluation order.
 */
export function getBindsReadFor(query: ConjunctiveQuery, distinguishedVariables: RDF.Variable[]): Bind[] {
  const readNames = new Set([
    ...distinguishedVariables.map(variable => variable.value),
    ...query.conditions.flatMap(condition => [ ...collectVariableNames(operationTransformer, condition) ]),
  ]);

  const readBinds: Bind[] = [];
  // A bind is only read by the binds after it
  for (const bind of query.binds.toReversed()) {
    if (readNames.has(bind.variable.value)) {
      readBinds.unshift(bind);
      // Collect vars in expression, not very expensive since it does not traverse the input over and over again.
      for (const name of collectVariableNames(operationTransformer, bind.expression)) {
        readNames.add(name);
      }
    }
  }
  return readBinds;
}
