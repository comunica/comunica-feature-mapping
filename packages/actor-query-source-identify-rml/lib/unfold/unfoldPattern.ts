import { getVariables } from '@comunica/bus-query-source-identify';
import type { ComunicaDataFactory } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { createConjunctiveFilter, termIsStaticTerm, wordsMayBeEqual } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { QUAD_TERM_NAMES, TRIPLE_TERM_NAMES } from 'rdf-terms';
import { toExpression } from './BodyValue';
import { HeadUnification } from './HeadUnification';
import { createVariableSupply, VariableRenaming } from './VariableRenaming';
import type { IViewDefinition } from './ViewDefinition';

/**
 * How the quads of a view are matched with a quad pattern.
 */
export interface IUnfoldPatternOptions {
  /**
   * If a pattern over the default graph matches the quads of all graphs.
   */
  unionDefaultGraph?: boolean;
}

/**
 * What the unfoldings of one quad pattern over each of the view definitions share.
 */
interface IUnfoldViewDefinitionOptions {
  /**
   * The variable to bind the graph of the generated quad to, if the pattern matches the quads of all graphs.
   * Its graph is then not matched, but kept until duplicates are removed, as a triple in two graphs is two quads.
   */
  unionGraphVariable?: RDF.Variable;
  /**
   * Creates a variable that is no variable of the pattern.
   */
  createVariable: () => RDF.Variable;
  /**
   * The factory to create operations with.
   */
  algebraFactory: AlgebraFactory;
}

/**
 * Rewrite a quad pattern over a view into an operation over the sources that the view is defined on.
 * @param pattern The quad pattern to match with the quads of the view.
 * @param viewDefinitions The view definitions that may generate a matching quad.
 * @param dataFactory The factory to create terms with.
 * @param options How the quads of the view are matched.
 * @return An operation in which only the variables of the pattern are in scope, and that is empty if no quad can match.
 */
export function unfoldPattern(
  pattern: Algebra.Pattern,
  viewDefinitions: IViewDefinition[],
  dataFactory: ComunicaDataFactory,
  options: IUnfoldPatternOptions = {},
): Algebra.Operation {
  const algebraFactory = new AlgebraFactory(dataFactory);
  const patternVariables = getVariables(pattern);
  // The variables of the view definitions are named apart from those of the pattern, which is their whole scope
  const createVariable = createVariableSupply(dataFactory, patternVariables);
  const unionGraphVariable = options.unionDefaultGraph === true && pattern.graph.termType === 'DefaultGraph' ?
    createVariable() :
    undefined;
  const viewDefinitionOptions = { unionGraphVariable, createVariable, algebraFactory };

  const matches = viewDefinitions
    .map(viewDefinition => unfoldViewDefinition(pattern, viewDefinition, viewDefinitionOptions))
    .filter(match => match !== undefined);
  if (matches.length === 0) {
    // The empty union is how Comunica writes an operation without solutions, like FILTER(false)
    return algebraFactory.createUnion([]);
  }
  const solutions = matches.length === 1 ? matches[0] : algebraFactory.createUnion(matches);

  // The quads of a view are a set, while its definitions generate the same quad for every solution that gives it
  if (!unionGraphVariable) {
    return algebraFactory.createDistinct(algebraFactory.createProject(solutions, patternVariables));
  }
  return algebraFactory.createProject(
    algebraFactory.createDistinct(algebraFactory.createProject(solutions, [ ...patternVariables, unionGraphVariable ])),
    patternVariables,
  );
}

/**
 * Rewrite a quad pattern into the solutions of one view definition that generate a matching quad.
 * @example pattern `?s ex:name ?s` over head `?x ex:name ?y`: the body, with `?x` renamed to `?s` and `?y` to
 *   `?view0`, under `FILTER(sameTerm(?s, ?view0))`.
 * @param pattern The quad pattern to match.
 * @param viewDefinition The view definition.
 * @param options What the pattern is unfolded with over each of the view definitions.
 * @return An operation that binds the variables of the pattern, or undefined if no generated quad can match.
 */
function unfoldViewDefinition(
  pattern: Algebra.Pattern,
  viewDefinition: IViewDefinition,
  options: IUnfoldViewDefinitionOptions,
): Algebra.Operation | undefined {
  const { head, body } = viewDefinition;
  const { unionGraphVariable, createVariable, algebraFactory } = options;
  const isUnionOfGraphs = unionGraphVariable !== undefined;
  // The default graph only matches itself
  if (!isUnionOfGraphs && (pattern.graph.termType === 'DefaultGraph') !== (head.graph.termType === 'DefaultGraph')) {
    return;
  }
  const matchedPositions = isUnionOfGraphs ? TRIPLE_TERM_NAMES : QUAD_TERM_NAMES;

  // 1. Skip the view definition if its body binds a head variable to no term that the pattern has there,
  //    before naming any of its variables, so that a pattern only unfolds into the view definitions that may match
  if (matchedPositions.some(position => bindsOtherTerm(viewDefinition, head[position], pattern[position]))) {
    return;
  }

  // 2. Bring the view definition in the scope of the pattern: name its head variables after pattern variables
  //    where they are at the same position, and all its other variables apart from those of the pattern
  const renaming = new VariableRenaming(createVariable);
  for (const position of matchedPositions) {
    renaming.nameAfterPattern(pattern[position], head[position]);
  }
  const renamedHead = renaming.renameHead(head);

  // 3. Require the generated quad to match the pattern
  const unification = new HeadUnification(renaming.patternVariables, algebraFactory);
  if (!matchedPositions.every(position => unification.unify(pattern[position], renamedHead[position]))) {
    // If any of them raise a contradiction, we contradict
    return;
  }

  // 4. Keep the solutions that generate a matching quad, and bind the pattern variables that the body does not
  let operation = createConjunctiveFilter(algebraFactory, renaming.renameBody(body), unification.conditions);
  for (const [ variable, value ] of unification.binds) {
    operation = algebraFactory.createExtend(operation, variable, value);
  }
  if (unionGraphVariable && renamedHead.graph.termType !== 'DefaultGraph') {
    operation = algebraFactory
      .createExtend(operation, unionGraphVariable, toExpression(algebraFactory, renamedHead.graph));
  }
  return operation;
}

/**
 * Check if the body of a view definition binds a head variable to no term that the pattern has at the same position:
 * to another constant, or to IRIs of words that the term of the pattern is not.
 * Then no quad that it generates matches, as their terms are never the same.
 * Only a term of the pattern that is the same in every solution is compared,
 * so a variable or a triple term with variables is left to the unification.
 * @param viewDefinition The view definition, with what its body binds variables to.
 * @param headTerm A term of the head.
 * @param patternTerm The term of the pattern at the same position.
 * @return If the body binds the head term to no term that the pattern term is.
 */
function bindsOtherTerm(viewDefinition: IViewDefinition, headTerm: RDF.Term, patternTerm: RDF.Term): boolean {
  if (headTerm.termType !== 'Variable' || !termIsStaticTerm(patternTerm)) {
    return false;
  }
  const constant = viewDefinition.constants.get(headTerm.value);
  if (constant !== undefined) {
    return !constant.equals(patternTerm);
  }
  const iriWords = viewDefinition.iriWords.get(headTerm.value);
  // ASSUMPTION: the words over-approximate the IRIs of the template (see getIriWords and wordsMayBeEqual), so only
  // their answer that the pattern term is none of them is acted on. The pattern term is ground, so no variable is
  // shared between both sides of the equation.
  return iriWords !== undefined &&
    (patternTerm.termType !== 'NamedNode' || !iriWords.some(word => wordsMayBeEqual(word, [ patternTerm.value ])));
}
