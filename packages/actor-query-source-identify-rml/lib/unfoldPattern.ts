import { getVariables } from '@comunica/bus-query-source-identify';
import type { ComunicaDataFactory } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { mapOperationVariables } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import type { QuadTermName } from 'rdf-terms';
import { QUAD_TERM_NAMES, TRIPLE_TERM_NAMES } from 'rdf-terms';

/**
 * How the quads of a view are matched with a quad pattern.
 */
export interface IUnfoldPatternOptions {
  /**
   * If a pattern over the default graph matches the quads of all graphs.
   */
  unionDefaultGraph?: boolean;
  /**
   * If a quad is matched once per solution of a view definition that generates it, instead of once.
   */
  asVirtualBag?: boolean;
}

/**
 * Rewrite a quad pattern over a view into an operation over the sources that the view is defined on.
 * @param pattern The quad pattern to match with the quads of the view.
 * @param viewDefinitions The construct operations that generate the quads of the view.
 * @param dataFactory The factory to create terms with.
 * @param options How the quads of the view are matched.
 * @return An operation in which only the variables of the pattern are in scope, and that is empty if no quad can match.
 */
export function unfoldPattern(
  pattern: Algebra.Pattern,
  viewDefinitions: Algebra.Construct[],
  dataFactory: ComunicaDataFactory,
  options: IUnfoldPatternOptions = {},
): Algebra.Operation {
  const algebraFactory = new AlgebraFactory(dataFactory);
  // The variables of the view definitions are named apart from those of the pattern, which is their whole scope
  const patternVariables = getVariables(pattern);
  let variableCount = 0;
  const createVariable = (): RDF.Variable => {
    let variable: RDF.Variable;
    do {
      variable = dataFactory.variable(`view${variableCount++}`);
    } while (patternVariables.some(patternVariable => patternVariable.equals(variable)));
    return variable;
  };

  const matchedPositions = options.unionDefaultGraph && pattern.graph.termType === 'DefaultGraph' ?
    TRIPLE_TERM_NAMES :
    QUAD_TERM_NAMES;
  const matches = viewDefinitions.flatMap(({ template, input }) => template
    .map(head => unfoldPatternOverHead(pattern, head, input, matchedPositions, createVariable, algebraFactory))
    .filter(match => match !== undefined));
  if (matches.length === 0) {
    // The empty union is how Comunica writes an operation without solutions, like FILTER(false)
    return algebraFactory.createUnion([]);
  }

  const solutions = algebraFactory.createProject(
    matches.length === 1 ? matches[0] : algebraFactory.createUnion(matches),
    patternVariables,
  );
  // The quads of a view are a set, while its definitions generate the same quad for every solution that gives it
  return options.asVirtualBag ? solutions : algebraFactory.createDistinct(solutions);
}

/**
 * Rewrite a quad pattern into the solutions of a view definition, for which the quad it generates matches the pattern.
 *
 * A view definition generates its head once per solution of its body, so the head is unified with the pattern:
 * - a head variable takes the name of the pattern variable at its position, so that the body binds it directly;
 * - a pattern variable that meets a constant, or a head variable named after another pattern variable, is a BIND;
 * - two terms that must be the same, such as those of a repeated variable, are a FILTER(sameTerm);
 * - every head variable is a FILTER(bound), as no quad is generated for a solution that leaves one unbound.
 * Every other variable of the body is renamed to a fresh one, so that it can not capture a variable of the pattern.
 * @example pattern `?s ex:name ?s` over head `?x ex:name ?y`: the body, with `?x` renamed to `?s` and `?y` to
 *   `?view0`, under `FILTER(bound(?s) && bound(?view0) && sameTerm(?s, ?view0))`.
 * @param pattern The quad pattern to match.
 * @param head The quad pattern that the view definition generates per solution of its body.
 * @param body The operation of the view definition.
 * @param matchedPositions The positions in which the terms of the pattern and the generated quad must match.
 * @param createVariable Creates a variable that is no variable of the pattern.
 * @param algebraFactory The factory to create operations with.
 * @return An operation that binds the variables of the pattern, or undefined if no generated quad can match.
 */
function unfoldPatternOverHead(
  pattern: Algebra.Pattern,
  head: Algebra.Pattern,
  body: Algebra.Operation,
  matchedPositions: QuadTermName[],
  createVariable: () => RDF.Variable,
  algebraFactory: AlgebraFactory,
): Algebra.Operation | undefined {
  // The new name of each variable of the view definition
  const bodyVariableNames = new Map<string, RDF.Variable>();
  // The term that each variable of the pattern is bound to so far, in the renamed body
  const patternVariableTerms = new Map<string, RDF.Term>();

  // 1. Name head variables after pattern variables. This is a pass of its own, so that the names do not depend on
  //    the order of the positions: `?s ex:p ?o` over head `?x ?y ?y` renames `?y` to `?o`, not to a fresh variable.
  for (const position of matchedPositions) {
    const patternTerm = pattern[position];
    const headTerm = head[position];
    // The default graph only matches itself, a view generates no triple terms, and other terms must be the same
    if (patternTerm.termType === 'Quad' ||
      (patternTerm.termType === 'DefaultGraph') !== (headTerm.termType === 'DefaultGraph') ||
      (patternTerm.termType !== 'Variable' && headTerm.termType !== 'Variable' && !patternTerm.equals(headTerm))) {
      return;
    }
    if (patternTerm.termType === 'Variable' && headTerm.termType === 'Variable' &&
      !patternVariableTerms.has(patternTerm.value) && !bodyVariableNames.has(headTerm.value)) {
      patternVariableTerms.set(patternTerm.value, patternTerm);
      bodyVariableNames.set(headTerm.value, patternTerm);
    }
  }

  // All variables of the body are renamed at once, so a fresh variable may share the name of a body variable that
  // is renamed itself: it only has to differ from the variables of the pattern
  const renameBodyVariable = (variable: RDF.Variable): RDF.Variable => {
    let name = bodyVariableNames.get(variable.value);
    if (!name) {
      name = createVariable();
      bodyVariableNames.set(variable.value, name);
    }
    return name;
  };

  // 2. Bind the pattern variables that are not named in the body, and require the terms that must be the same
  const sameTerms: [RDF.Term, RDF.Term][] = [];
  const patternVariableBinds: [RDF.Variable, RDF.Term][] = [];
  for (const position of matchedPositions) {
    const patternTerm = pattern[position];
    const headTerm = head[position].termType === 'Variable' ? renameBodyVariable(head[position]) : head[position];

    const patternTermSoFar = patternTerm.termType === 'Variable' ?
      patternVariableTerms.get(patternTerm.value) :
      patternTerm;
    if (!patternTermSoFar) {
      patternVariableTerms.set(patternTerm.value, headTerm);
      patternVariableBinds.push([ <RDF.Variable> patternTerm, headTerm ]);
    } else if (patternTermSoFar.termType === 'Variable' || headTerm.termType === 'Variable') {
      if (!patternTermSoFar.equals(headTerm)) {
        sameTerms.push([ patternTermSoFar, headTerm ]);
      }
    } else if (!patternTermSoFar.equals(headTerm)) {
      // A repeated pattern variable can not be two constants
      return;
    }
  }

  // 3. Keep the solutions that generate a quad, in which the terms that must be the same are
  const createFunctionCall = (operator: string, terms: RDF.Term[]): Algebra.Expression => algebraFactory
    .createOperatorExpression(operator, terms.map(term => algebraFactory.createTermExpression(term)));
  const conditions = [
    ...getVariables(head).map(headVariable => createFunctionCall('bound', [ renameBodyVariable(headVariable) ])),
    ...sameTerms.map(terms => createFunctionCall('sameterm', terms)),
  ];

  let operation = mapOperationVariables(body, renameBodyVariable);
  if (conditions.length > 0) {
    operation = algebraFactory.createFilter(operation, conditions
      .reduce((left, right) => algebraFactory.createOperatorExpression('&&', [ left, right ])));
  }
  for (const [ variable, term ] of patternVariableBinds) {
    operation = algebraFactory.createExtend(operation, variable, algebraFactory.createTermExpression(term));
  }
  return operation;
}
