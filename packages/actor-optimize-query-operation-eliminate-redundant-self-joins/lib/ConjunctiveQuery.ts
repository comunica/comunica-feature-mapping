import type { Bind, MappingSource, TransformationContext } from '@comunica/utils-mapping';
import {
  collectVariableNames,
  cpMetaOf,
  freshVarGenerator,
  getKnownBindings,
  getTermGenerator,
  isKnownStringLiteral,
  isMappingSource,
  isRdfVar,
  isStableExpression,
  isSubsetOf,
  isVariableExpression,
  operationTransformer,
  renameVariables,
  sameTermsHaveSamePartTexts,
  splitConjunction,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';

/**
 * An operation that reads data and binds each of its variables: a quad pattern, or a SOURCE operation.
 * GRAPH, SERVICE and paths are not flattened yet: a GRAPH sets the graph of the patterns within, a SILENT SERVICE gives
 * a solution when its endpoint fails, and a path can repeat or negate, which no conjunctive query expresses. Neither
 * does it express a SOURCE with groups, which can leave variables unbound.
 */
export type Atom = Algebra.Pattern | MappingSource;

/**
 * An operation as a conjunctive query: atoms, binds that compute variables from them, and conditions on both, all in
 * one scope, as the variables that projections hide are renamed apart.
 */
export interface ConjunctiveQuery {
  atoms: Atom[];
  /**
   * The binds in evaluation order: a bind only reads the variables of atoms and of earlier binds. A copy, a bind of a
   * variable, groups two variables that are equal, and each bind and condition reads the representative of a group.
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
      default: {
        const atom = <Algebra.Operation | MappingSource> current;
        return atom.type === Algebra.Types.PATTERN || (isMappingSource(atom) && !atom.referenceGroups) ?
            { atoms: [ atom ], binds: [], conditions: []} :
          undefined;
      }
    }
  }

  function hideVariables(query: ConjunctiveQuery, visibleVariables: RDF.Variable[]): ConjunctiveQuery {
    const visibleNames = new Set(visibleVariables.map(variable => variable.value));
    const renames = new Map([ ...collectVariableNames(c.astTransformer, query) ]
      .filter(name => !visibleNames.has(name))
      .map(name => [ name, coinHiddenVariable().value ]));
    return renameVariables(c, query, renames);
  }

  /**
   * Let each bind and condition read the representative of the group of variables that copies make equal, rather than
   * another member: `BIND(?a AS ?b) BIND(?b AS ?c) FILTER(?c != 1)` becomes `BIND(?a AS ?b) BIND(?a AS ?c)
   * FILTER(?a != 1)`. The representative is the member that no copy binds, which is bound before the others.
   * @param query The conjunctive query.
   * @return The conjunctive query that reads representatives only.
   */
  function readRepresentatives(query: ConjunctiveQuery): ConjunctiveQuery {
    const representativeNames = new Map<string, string>();
    const binds = query.binds.map(({ variable, expression }) => {
      const read = renameVariables(c, expression, representativeNames);
      if (isVariableExpression(read)) {
        representativeNames.set(variable.value, read.term.value);
      }
      return { variable, expression: read };
    });
    const conditions = query.conditions.map(condition => renameVariables(c, condition, representativeNames));
    return { atoms: query.atoms, binds, conditions };
  }

  const query = flatten(operation);
  return query && bindsOnlyUnboundVariables(c, query) ? readRepresentatives(query) : undefined;
}

/**
 * Get the variables whose values some given ones determine in a conjunctive query: those of binds that read only
 * determined variables, and the variables that the value of a determined bind determines in turn.
 * @param query The conjunctive query.
 * @param givenNames The variables whose values are given.
 * @return The determined variables, the given ones included.
 */
export function getDeterminedVariableNames(query: ConjunctiveQuery, givenNames: Iterable<string>): Set<string> {
  const determinedNames = new Set(givenNames);
  const stringLiteralNames = new Set(query.atoms.flatMap(atom => [ ...getKnownBindings(atom) ]
    .filter(([ , knownBinding ]) => isKnownStringLiteral(knownBinding))
    .map(([ name ]) => name)));
  const binds = query.binds.map(({ variable, expression }) => ({
    variable,
    reads: collectVariableNames(operationTransformer, expression),
    determines: getNamesDeterminedByValue(expression, stringLiteralNames),
  }));
  let previousSize: number;
  do {
    previousSize = determinedNames.size;
    for (const { variable, reads, determines } of binds) {
      if (isSubsetOf(reads, determinedNames)) {
        determinedNames.add(variable.value);
      } else if (determinedNames.has(variable.value)) {
        for (const name of determines) {
          determinedNames.add(name);
        }
      }
    }
  } while (determinedNames.size > previousSize);
  return determinedNames;
}

/**
 * Get the variables that the value of an expression determines: the representative that a copy reads, and the
 * variables of a term generator whose value splits in one way and that it inserts as their string values, which are
 * the variables themselves for xsd:string literals: `to-literal(xsd:string, "city ", ?x)` determines such an ?x.
 * @param expression The expression of a bind.
 * @param stringLiteralNames The variables that are known to be bound to xsd:string literals.
 * @return The names of the determined variables.
 */
function getNamesDeterminedByValue(expression: Algebra.Expression, stringLiteralNames: Set<string>): string[] {
  if (isVariableExpression(expression)) {
    return [ expression.term.value ];
  }
  // `to-iri` encodes the string values of its variables
  const generator = getTermGenerator(expression);
  if (!generator || generator.kind === 'iri' || !sameTermsHaveSamePartTexts(generator, generator)) {
    return [];
  }
  return generator.parts
    .filter((part): part is RDF.Variable => typeof part !== 'string' && isRdfVar(part))
    .map(({ value }) => value)
    .filter(name => stringLiteralNames.has(name));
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
