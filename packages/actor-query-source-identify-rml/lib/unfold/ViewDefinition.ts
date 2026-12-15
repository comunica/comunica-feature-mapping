import { pullUpExtends } from '@comunica/actor-optimize-query-operation-pull-up-extends';
import type { ComunicaDataFactory } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory, algebraUtils } from '@comunica/utils-algebra';
import { createConjunctiveFilter, createTransformationContext } from '@comunica/utils-mapping';
import type { Algebra as TraqulaAlgebra } from '@traqula/algebra-transformations-1-2';
import { someTermsNested } from 'rdf-terms';
import { createValidityConditions } from './quadValidity';

/**
 * A quad that a view generates once per solution of a body.
 */
export interface IViewDefinition {
  /**
   * The quad pattern to instantiate, without blank nodes.
   */
  head: Algebra.Pattern;
  /**
   * The operation whose solutions instantiate the head, which only keeps those that give a valid RDF 1.2 quad.
   */
  body: Algebra.Operation;
}

/**
 * The functions that give another term on every call, such as a fresh blank node.
 */
const FRESH_TERM_FUNCTIONS = new Set([ 'bnode', 'rand', 'uuid', 'struuid' ]);

/**
 * Split construct operations into a view definition per quad of their templates, which only keeps valid quads.
 * Their constants are first floated into their templates, so that unfolding matches them without reading the body.
 * A view definition must generate the same quads every time it is unfolded, so that the patterns over it join.
 * @param constructs The construct operations that define a view.
 * @param dataFactory The factory to create terms with.
 * @return The view definitions.
 * @throws Error if a template has a blank node, or a body calls a function that gives a fresh term,
 *   as these are generated anew every time.
 */
export function createViewDefinitions(
  constructs: Algebra.Construct[],
  dataFactory: ComunicaDataFactory,
): IViewDefinition[] {
  const algebraFactory = new AlgebraFactory(dataFactory);
  const transformationContext = createTransformationContext(algebraFactory);
  const viewDefinitions: IViewDefinition[] = [];

  const normalizedConstructs = constructs.map(construct =>
    <Algebra.Construct> pullUpExtends(transformationContext, <TraqulaAlgebra.Construct> construct));
  for (const { template, input } of normalizedConstructs) {
    if (callsFreshTermFunction(input)) {
      throw new Error('A view definition can not call BNODE, RAND, UUID or STRUUID in its body, ' +
        'as every call gives another term.');
    }
    for (const head of template) {
      if (someTermsNested(head, term => term.termType === 'BlankNode')) {
        throw new Error('A view definition can not generate blank nodes in its head, only terms of its body.');
      }
      // A head with a constant that its position does not admit generates no quads, so it defines nothing
      const validityConditions = createValidityConditions(head, algebraFactory, dataFactory);
      if (validityConditions) {
        viewDefinitions.push({ head, body: createConjunctiveFilter(algebraFactory, input, validityConditions) });
      }
    }
  }
  return viewDefinitions;
}

/**
 * Check if an operation calls a function that gives another term on every call.
 * @param operation An operation.
 * @return If one of its expressions calls such a function.
 */
function callsFreshTermFunction(operation: Algebra.Operation): boolean {
  let isCalled = false;
  algebraUtils.visitOperationSub(operation, {}, {
    expression: { operator: { preVisitor: ({ operator }) => {
      isCalled = FRESH_TERM_FUNCTIONS.has(operator);
      return { shortcut: isCalled };
    } }},
  });
  return isCalled;
}
