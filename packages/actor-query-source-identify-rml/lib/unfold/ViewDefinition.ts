import type { ComunicaDataFactory } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory, algebraUtils } from '@comunica/utils-algebra';
import type { Word } from '@comunica/utils-mapping';
import { createConjunctiveFilter, getConstantBindings, getIriWordBindings } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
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
  /**
   * The constants that the body binds some of its variables to, if it binds them,
   * so that a pattern with another term at the position of such a head variable is not unfolded.
   */
  constants: ReadonlyMap<string, RDF.Term>;
  /**
   * The words of the IRIs that the body binds some of its variables to, if it binds them, such as those of a template,
   * so that a pattern with an IRI of none of them at the position of such a head variable is not unfolded.
   */
  iriWords: ReadonlyMap<string, Word[]>;
}

/**
 * The functions that give another term on every call, such as a fresh blank node.
 */
const FRESH_TERM_FUNCTIONS = new Set([ 'bnode', 'rand', 'uuid', 'struuid' ]);

/**
 * Split construct operations into a view definition per quad of their templates, which only keeps valid quads.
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
  const viewDefinitions: IViewDefinition[] = [];

  for (const { template, input } of constructs) {
    if (callsFreshTermFunction(input)) {
      throw new Error('A view definition can not call BNODE, RAND, UUID or STRUUID in its body, ' +
        'as every call gives another term.');
    }
    const constants = getConstantBindings(input);
    const iriWords = getIriWordBindings(input);
    for (const head of template) {
      if (someTermsNested(head, term => term.termType === 'BlankNode')) {
        throw new Error('A view definition can not generate blank nodes in its head, only terms of its body.');
      }
      // A head with a constant that its position does not admit generates no quads, so it defines nothing
      const validityConditions = createValidityConditions(head, algebraFactory, dataFactory);
      if (validityConditions) {
        viewDefinitions.push({
          head,
          body: createConjunctiveFilter(algebraFactory, input, validityConditions),
          constants,
          iriWords,
        });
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
