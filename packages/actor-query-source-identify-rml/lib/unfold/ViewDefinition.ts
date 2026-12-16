import type { ComunicaDataFactory } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import type { Word } from '@comunica/utils-mapping';
import { createConjunctiveFilter, getIriWordBindings, unstableFunctionCalledBy } from '@comunica/utils-mapping';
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
  /**
   * The words of the IRIs that the body binds some of its variables to, if it binds them, so that the unification of a
   * pattern with the head finds the terms that never match, such as an IRI that a template does not give.
   */
  iriWordBindings: ReadonlyMap<string, Word[]>;
}

/**
 * Split construct operations into a construct per quad of their templates, which only keeps valid quads.
 * Each is a view definition, which the optimizers can then optimize on its own.
 * A view definition must generate the same quads every time it is unfolded, so that the patterns over it join.
 * @param constructs The construct operations that define a view.
 * @param dataFactory The factory to create terms with.
 * @return The constructs of the view definitions.
 * @throws Error if a template has a blank node, or a body calls a function that gives a fresh term,
 *   as these are generated anew every time.
 */
export function createViewDefinitionConstructs(
  constructs: Algebra.Construct[],
  dataFactory: ComunicaDataFactory,
): Algebra.Construct[] {
  const algebraFactory = new AlgebraFactory(dataFactory);
  const viewDefinitionConstructs: Algebra.Construct[] = [];

  for (const { template, input } of constructs) {
    // The analyses of utils-mapping read the operations of the SPARQL algebra, which a lowered mapping holds
    if (unstableFunctionCalledBy(<SparqlAlgebra.Operation> input)) {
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
        viewDefinitionConstructs.push(algebraFactory
          .createConstruct(createConjunctiveFilter(algebraFactory, input, validityConditions), [ head ]));
      }
    }
  }
  return viewDefinitionConstructs;
}

/**
 * Get the view definitions of constructs, such as those of {@link createViewDefinitionConstructs} once optimized.
 * @param constructs The constructs, whose inputs only keep valid quads.
 * @return A view definition per quad of their templates.
 */
export function createViewDefinitions(constructs: Algebra.Construct[]): IViewDefinition[] {
  return constructs.flatMap(({ input, template }) => {
    // The optimizers write the constants of a body into its head, which the unification reads itself
    const iriWordBindings = getIriWordBindings(input);
    return template.map(head => ({ head, body: input, iriWordBindings }));
  });
}
