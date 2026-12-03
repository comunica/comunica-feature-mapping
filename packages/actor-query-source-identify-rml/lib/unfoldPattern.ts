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
    // Comunica representation of FilterFalse / empty operation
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
 * Rewrite a quad pattern into the solutions of a view definition whose generated quad matches the pattern.
 * @param pattern The quad pattern to match.
 * @param head The quad pattern that the view definition instantiates per solution of its body.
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
  // Todo: wrap createVariable such that it cannot create variables that are in scope of our body.

  // The variable in the unfolded operation of each variable of the view definition
  const unfoldedVariables = new Map<string, RDF.Variable>();
  // The term of the unfolded operation that each variable of the pattern is equal to
  const patternVariableValues = new Map<string, RDF.Term>();

  // A variable of the head takes the name of the pattern variable in its position, if both are still free.
  // This is a pass of its own, so that the names do not depend on the order of the positions.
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
      !patternVariableValues.has(patternTerm.value) && !unfoldedVariables.has(headTerm.value)) {
      patternVariableValues.set(patternTerm.value, patternTerm);
      unfoldedVariables.set(headTerm.value, patternTerm);
    }
  }
  // All other variables of the view definition are named apart from the variables of the pattern
  const unfoldVariable = (variable: RDF.Variable): RDF.Variable => {
    let unfoldedVariable = unfoldedVariables.get(variable.value);
    if (!unfoldedVariable) {
      unfoldedVariable = createVariable();
      unfoldedVariables.set(variable.value, unfoldedVariable);
    }
    return unfoldedVariable;
  };

  const equalTerms: [RDF.Term, RDF.Term][] = [];
  const extensions: [RDF.Variable, RDF.Term][] = [];
  for (const position of matchedPositions) {
    const patternTerm = pattern[position];
    const headTerm = head[position].termType === 'Variable' ? unfoldVariable(head[position]) : head[position];

    const patternValue = patternTerm.termType === 'Variable' ?
      patternVariableValues.get(patternTerm.value) :
      patternTerm;
    if (!patternValue) {
      // The first value of a pattern variable binds it
      patternVariableValues.set(patternTerm.value, headTerm);
      extensions.push([ <RDF.Variable> patternTerm, headTerm ]);
    } else if (patternValue.termType === 'Variable' || headTerm.termType === 'Variable') {
      if (!patternValue.equals(headTerm)) {
        equalTerms.push([ patternValue, headTerm ]);
      }
    } else if (!patternValue.equals(headTerm)) {
      // A repeated pattern variable can not be two terms
      return;
    }
  }

  const createFunctionCall = (operator: string, terms: RDF.Term[]): Algebra.Expression => algebraFactory
    .createOperatorExpression(operator, terms.map(term => algebraFactory.createTermExpression(term)));
  // A quad is only generated for the solutions that bind all variables of the head
  const conditions = [
    ...getVariables(head).map(headVariable => createFunctionCall('bound', [ unfoldVariable(headVariable) ])),
    ...equalTerms.map(terms => createFunctionCall('sameterm', terms)),
  ];

  let operation = mapOperationVariables(body, unfoldVariable);
  if (conditions.length > 0) {
    operation = algebraFactory.createFilter(operation, conditions
      .reduce((left, right) => algebraFactory.createOperatorExpression('&&', [ left, right ])));
  }
  for (const [ variable, term ] of extensions) {
    operation = algebraFactory.createExtend(operation, variable, algebraFactory.createTermExpression(term));
  }
  return operation;
}
