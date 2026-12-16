import type { ComunicaDataFactory } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import {
  createConjunctiveFilter,
  createTransformationContext,
  unstableFunctionCalledBy,
} from '@comunica/utils-mapping';
import type { Algebra as SparqlAlgebra } from '@traqula/algebra-transformations-1-2';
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
 * Split constructs into a construct per quad of their templates, so that each is optimized as one view definition.
 * @param constructs The constructs.
 * @param algebraFactory The factory to create constructs with.
 * @return A construct per quad, with the input of the construct it comes from.
 */
export function splitConstructsPerQuad(
  constructs: Algebra.Construct[],
  algebraFactory: AlgebraFactory,
): Algebra.Construct[] {
  return constructs.flatMap(({ input, template }) =>
    template.map(quad => algebraFactory.createConstruct(input, [ quad ])));
}

/**
 * Split constructs into a view definition per quad of their templates, which only keeps valid quads.
 * A view definition must generate the same quads every time it is unfolded, so that the patterns over it join.
 * @param constructs The constructs that define a view.
 * @param dataFactory The factory to create terms with.
 * @return The view definitions, without those that generate no valid quad.
 * @throws Error if a template has a blank node, or an input calls a function that gives a fresh term,
 *   as these are generated anew every time.
 */
export function createViewDefinitions(
  constructs: Algebra.Construct[],
  dataFactory: ComunicaDataFactory,
): IViewDefinition[] {
  const algebraFactory = new AlgebraFactory(dataFactory);
  const transformationContext = createTransformationContext(algebraFactory);
  const viewDefinitions: IViewDefinition[] = [];

  for (const construct of constructs) {
    // The analyses of utils-mapping read the operations of the SPARQL algebra, which a lowered mapping holds
    const input = <SparqlAlgebra.Operation> construct.input;
    const freshTermFunction = unstableFunctionCalledBy(input);
    if (freshTermFunction) {
      throw new Error(`A view definition can not call ${freshTermFunction.toUpperCase()} in its body, ` +
        'as every call gives another term.');
    }
    for (const head of construct.template) {
      if (someTermsNested(head, term => term.termType === 'BlankNode')) {
        throw new Error('A view definition can not generate blank nodes in its head, only terms of its body.');
      }
      const validityConditions = createValidityConditions(head, input, transformationContext);
      if (validityConditions) {
        viewDefinitions.push({ head, body: createConjunctiveFilter(algebraFactory, input, validityConditions) });
      }
    }
  }
  return viewDefinitions;
}
