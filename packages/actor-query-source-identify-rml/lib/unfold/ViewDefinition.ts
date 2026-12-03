import type { ComunicaDataFactory } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { MappingAlgebraFactory } from '@comunica/utils-mapping';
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
 * Split construct operations into a view definition per quad of their templates, which only keeps valid quads.
 * @param constructs The construct operations that define a view.
 * @param dataFactory The factory to create terms with.
 * @return The view definitions.
 * @throws Error if a template has a blank node, which a construct operation generates anew per solution.
 */
export function createViewDefinitions(
  constructs: Algebra.Construct[],
  dataFactory: ComunicaDataFactory,
): IViewDefinition[] {
  const algebraFactory = new MappingAlgebraFactory(dataFactory);
  const viewDefinitions: IViewDefinition[] = [];

  for (const { template, input } of constructs) {
    for (const head of template) {
      if (someTermsNested(head, term => term.termType === 'BlankNode')) {
        throw new Error('A view definition can not generate blank nodes in its head, only terms of its body.');
      }
      // A head with a constant that its position does not admit generates no quads, so it defines nothing
      const validityConditions = createValidityConditions(head, algebraFactory, dataFactory);
      if (validityConditions) {
        viewDefinitions.push({ head, body: algebraFactory.createConjunctiveFilter(input, validityConditions) });
      }
    }
  }
  return viewDefinitions;
}
