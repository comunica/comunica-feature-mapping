import { getVariables } from '@comunica/bus-query-source-identify';
import type { ComunicaDataFactory } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { MappingAlgebraFactory } from '@comunica/utils-mapping';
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
  /**
   * If a quad is matched once per solution of a view definition that generates it, instead of once.
   */
  asVirtualBag?: boolean;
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
  const algebraFactory = new MappingAlgebraFactory(dataFactory);
  const patternVariables = getVariables(pattern);
  // The variables of the view definitions are named apart from those of the pattern, which is their whole scope
  const createVariable = createVariableSupply(dataFactory, patternVariables);
  const isUnionOfGraphs = options.unionDefaultGraph === true && pattern.graph.termType === 'DefaultGraph';
  // Over the union of all graphs, a triple in two graphs is two quads: the graph is kept until duplicates are removed
  const graphVariable = isUnionOfGraphs && !options.asVirtualBag ? createVariable() : undefined;

  const matches = viewDefinitions
    .map(viewDefinition =>
      unfoldViewDefinition(pattern, viewDefinition, isUnionOfGraphs, graphVariable, createVariable, algebraFactory))
    .filter(match => match !== undefined);
  if (matches.length === 0) {
    // The empty union is how Comunica writes an operation without solutions, like FILTER(false)
    return algebraFactory.createUnion([]);
  }
  const solutions = matches.length === 1 ? matches[0] : algebraFactory.createUnion(matches);

  if (options.asVirtualBag) {
    return algebraFactory.createProject(solutions, patternVariables);
  }
  // The quads of a view are a set, while its definitions generate the same quad for every solution that gives it
  if (!graphVariable) {
    return algebraFactory.createDistinct(algebraFactory.createProject(solutions, patternVariables));
  }
  return algebraFactory.createProject(
    algebraFactory.createDistinct(algebraFactory.createProject(solutions, [ ...patternVariables, graphVariable ])),
    patternVariables,
  );
}

/**
 * Rewrite a quad pattern into the solutions of one view definition that generate a matching quad.
 * @example pattern `?s ex:name ?s` over head `?x ex:name ?y`: the body, with `?x` renamed to `?s` and `?y` to
 *   `?view0`, under `FILTER(sameTerm(?s, ?view0))`.
 * @param pattern The quad pattern to match.
 * @param viewDefinition The view definition.
 * @param viewDefinition.head The quad pattern that the view definition generates per solution of its body.
 * @param viewDefinition.body The operation of the view definition.
 * @param isUnionOfGraphs If the pattern matches the quads of all graphs, so its graph is not matched.
 * @param graphVariable The variable to bind the graph of the generated quad to, if it must be kept.
 * @param createVariable Creates a variable that is no variable of the pattern.
 * @param algebraFactory The factory to create operations with.
 * @return An operation that binds the variables of the pattern, or undefined if no generated quad can match.
 */
function unfoldViewDefinition(
  pattern: Algebra.Pattern,
  { head, body }: IViewDefinition,
  isUnionOfGraphs: boolean,
  graphVariable: RDF.Variable | undefined,
  createVariable: () => RDF.Variable,
  algebraFactory: MappingAlgebraFactory,
): Algebra.Operation | undefined {
  const matchedPositions = isUnionOfGraphs ? TRIPLE_TERM_NAMES : QUAD_TERM_NAMES;

  // 1. Bring the view definition in the scope of the pattern: name its head variables after pattern variables
  //    where they are at the same position, and all its other variables apart from those of the pattern
  const renaming = new VariableRenaming(createVariable);
  for (const position of matchedPositions) {
    renaming.nameAfterPattern(pattern[position], head[position]);
  }
  const renamedHead = renaming.renameHead(head);

  // 2. Require the generated quad to match the pattern, where the default graph only matches itself
  const isGraphMatched = isUnionOfGraphs ||
    (pattern.graph.termType === 'DefaultGraph') === (renamedHead.graph.termType === 'DefaultGraph');
  const unification = new HeadUnification(renaming.patternVariables, algebraFactory);
  if (!isGraphMatched ||
    !matchedPositions.every(position => unification.unify(pattern[position], renamedHead[position]))) {
    return;
  }

  // 3. Keep the solutions that generate a matching quad, and bind the pattern variables that the body does not
  let operation = algebraFactory.createConjunctiveFilter(renaming.renameBody(body), unification.conditions);
  for (const [ variable, value ] of unification.binds) {
    operation = algebraFactory.createExtend(operation, variable, value);
  }
  if (graphVariable && renamedHead.graph.termType !== 'DefaultGraph') {
    operation = algebraFactory.createExtend(operation, graphVariable, toExpression(algebraFactory, renamedHead.graph));
  }
  return operation;
}
