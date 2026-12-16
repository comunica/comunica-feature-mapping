import type { ComunicaDataFactory } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory, algebraUtils } from '@comunica/utils-algebra';
import {
  createConjunctiveFilter,
  getConstantBindings,
  getIriWordBindings,
  unstableOperators,
} from '@comunica/utils-mapping';
import { someTermsNested } from 'rdf-terms';
import type { KnownBinding } from './BodyValue';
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
   * What the body binds some of its variables to, if it binds them, so that the unification of a pattern with the head
   * finds the terms that never match, such as another constant or an IRI that a template does not give.
   */
  bindings: ReadonlyMap<string, KnownBinding>;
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
    const bindings = getKnownBindings(input);
    return template.map(head => ({ head, body: input, bindings }));
  });
}

/**
 * Get what a body binds its variables to, as far as the walks of utils-mapping find:
 * the words of IRIs, which includes the one word of a constant IRI, or else a constant that is no IRI.
 * @param body The body of a view definition.
 * @return What it binds each of those variables to.
 */
function getKnownBindings(body: Algebra.Operation): Map<string, KnownBinding> {
  const bindings = new Map<string, KnownBinding>();
  for (const [ name, iriWords ] of getIriWordBindings(body)) {
    bindings.set(name, { iriWords });
  }
  for (const [ name, term ] of getConstantBindings(body)) {
    if (term.termType !== 'NamedNode') {
      bindings.set(name, { term });
    }
  }
  return bindings;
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
      isCalled = unstableOperators.has(operator);
      return { shortcut: isCalled };
    } }},
  });
  return isCalled;
}
