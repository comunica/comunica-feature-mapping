import type { ComunicaDataFactory } from '@comunica/types';
import type { Algebra, AlgebraFactory } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';
import type { QuadTermName } from 'rdf-terms';
import { QUAD_TERM_NAMES } from 'rdf-terms';

/**
 * The terms that a position of a quad admits in RDF 1.2, from least to most restrictive: each holds the next.
 */
enum Admitted {
  /**
   * Any term.
   */
  TERM,
  /**
   * An IRI or a blank node.
   */
  RESOURCE,
  /**
   * An IRI.
   */
  IRI,
}

/**
 * The terms admitted in each position of a quad, and of a triple term.
 */
const ADMITTED_PER_POSITION: Record<QuadTermName, Admitted> = {
  subject: Admitted.RESOURCE,
  predicate: Admitted.IRI,
  object: Admitted.TERM,
  graph: Admitted.RESOURCE,
};

/**
 * Create the conditions under which a quad pattern is instantiated to a valid RDF 1.2 quad.
 * @param pattern A quad pattern without blank nodes.
 * @param algebraFactory The factory to create expressions with.
 * @param dataFactory The factory to create terms with.
 * @return A condition per variable of the pattern, which also requires it to be bound,
 *   or undefined if the constants of the pattern make every quad invalid.
 */
export function createValidityConditions(
  pattern: RDF.BaseQuad,
  algebraFactory: AlgebraFactory,
  dataFactory: ComunicaDataFactory,
): Algebra.Expression[] | undefined {
  // The terms that each variable must be, by its most restrictive position
  const admittedPerVariable = new Map<string, Admitted>();
  if (!areConstantsAdmitted(pattern, admittedPerVariable)) {
    return undefined;
  }
  return [ ...admittedPerVariable ].map(([ name, admitted ]) =>
    createAdmittedCondition(algebraFactory, dataFactory.variable(name), admitted));
}

/**
 * Check if the constants of a quad are admitted at their positions, and record the positions of its variables.
 * @param quad A quad pattern, or a triple term of one.
 * @param admittedPerVariable The terms that each variable must be so far, which is made more restrictive.
 * @return If no constant makes the quad invalid.
 */
function areConstantsAdmitted(quad: RDF.BaseQuad, admittedPerVariable: Map<string, Admitted>): boolean {
  return QUAD_TERM_NAMES.every((position) => {
    const term = quad[position];
    const admitted = ADMITTED_PER_POSITION[position];
    switch (term.termType) {
      case 'Variable': {
        const admittedSoFar = admittedPerVariable.get(term.value);
        // Admitted is more restrictive than admittedSoFar
        if (admittedSoFar === undefined || admitted > admittedSoFar) {
          admittedPerVariable.set(term.value, admitted);
        }
        return true;
      }
      // Like a literal, a triple term is only admitted as object
      case 'Literal':
        // Can contradict
        return admitted === Admitted.TERM;
      case 'Quad':
        // Should be allowed in position (can contradict)
        return admitted === Admitted.TERM && areConstantsAdmitted(term, admittedPerVariable);
      default:
        // An IRI is admitted everywhere, and the default graph only occurs as graph
        return true;
    }
  });
}

/**
 * Create the condition that a variable is a term that its positions admit.
 * @param algebraFactory The factory to create expressions with.
 * @param variable The variable.
 * @param admitted The terms that its positions admit.
 * @return The condition, which also requires the variable to be bound.
 */
function createAdmittedCondition(
  algebraFactory: AlgebraFactory,
  variable: RDF.Variable,
  admitted: Admitted,
): Algebra.Expression {
  const argument = [ algebraFactory.createTermExpression(variable) ];
  switch (admitted) {
    case Admitted.IRI:
      return algebraFactory.createOperatorExpression('isiri', argument);
    case Admitted.RESOURCE:
      return algebraFactory.createOperatorExpression('||', [
        algebraFactory.createOperatorExpression('isiri', argument),
        algebraFactory.createOperatorExpression('isblank', argument),
      ]);
    case Admitted.TERM:
      return algebraFactory.createOperatorExpression('bound', argument);
  }
}
