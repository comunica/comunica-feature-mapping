import type { ComunicaDataFactory } from '@comunica/types';
import type { Algebra, AlgebraFactory } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';
import type { QuadTermName } from 'rdf-terms';
import { everyTermsNested } from 'rdf-terms';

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

  const areConstantsAdmitted = everyTermsNested(pattern, (term, positions) => {
    // A triple term is only an object
    if (positions.slice(0, -1).some(position => position !== 'object')) {
      return false;
    }
    const admitted = ADMITTED_PER_POSITION[positions.at(-1)!];
    if (term.termType === 'Variable') {
      admittedPerVariable.set(term.value, Math.max(admitted, admittedPerVariable.get(term.value) ?? admitted));
      return true;
    }
    // An IRI is admitted everywhere, and the default graph only occurs as graph
    return term.termType !== 'Literal' || admitted === Admitted.TERM;
  });

  if (!areConstantsAdmitted) {
    return undefined;
  }
  return [ ...admittedPerVariable ].map(([ name, admitted ]) =>
    createAdmittedCondition(algebraFactory, dataFactory.variable(name), admitted));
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
