import type { RangeSet, TransformationContext } from '@comunica/utils-mapping';
import {
  access,
  assertBound,
  assertTermType,
  conjunctAsExpression,
  cpMetaOf,
  graphRange,
  isSubsetOf,
  objectRange,
  predicateRange,
  subjectRange,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import type { Algebra } from '@traqula/algebra-transformations-1-2';
import type { QuadTermName } from 'rdf-terms';
import { QUAD_TERM_NAMES } from 'rdf-terms';

/**
 * The term types admitted in each position of a quad, and of a triple term.
 */
const RANGE_PER_POSITION: Record<QuadTermName, RangeSet> = {
  subject: subjectRange,
  predicate: predicateRange,
  object: objectRange,
  graph: graphRange,
};

/**
 * Create the conditions under which the solutions of a body instantiate a quad pattern to a valid RDF 1.2 quad.
 * @param pattern A quad pattern without blank nodes.
 * @param body The operation whose solutions instantiate the pattern.
 * @param transformationContext The context to analyze the body in.
 * @return A condition per variable that the body does not certainly bind to a term its positions admit,
 *   or undefined if no solution gives a valid quad.
 */
export function createValidityConditions(
  pattern: RDF.BaseQuad,
  body: Algebra.Operation,
  transformationContext: TransformationContext,
): Algebra.Expression[] | undefined {
  const admittedPerVariable = new Map<string, RangeSet>();
  if (!areConstantsAdmitted(pattern, admittedPerVariable)) {
    return undefined;
  }
  const { cVars, vRanges } = cpMetaOf(transformationContext, body);
  const conditions: Algebra.Expression[] = [];
  for (const [ name, admitted ] of admittedPerVariable) {
    const range = vRanges.rangeOf(name);
    if (range.meet(admitted).size === 0) {
      return undefined;
    }
    if (!cVars.has(name) || !isSubsetOf(range, admitted)) {
      // Any term is admitted where a variable is bound
      const assertion = isSubsetOf(objectRange, admitted) ? assertBound() : assertTermType(admitted);
      conditions.push(conjunctAsExpression(transformationContext, { access: access(name), assertion }));
    }
  }
  return conditions;
}

/**
 * Check if the constants of a quad are admitted at their positions, and record the positions of its variables.
 * @param quad A quad pattern, or a triple term of one.
 * @param admittedPerVariable The term types that each variable must be so far, which are narrowed.
 * @return If no constant makes the quad invalid.
 */
function areConstantsAdmitted(quad: RDF.BaseQuad, admittedPerVariable: Map<string, RangeSet>): boolean {
  return QUAD_TERM_NAMES.every((position) => {
    const term = quad[position];
    const admitted = RANGE_PER_POSITION[position];
    switch (term.termType) {
      case 'Variable':
        admittedPerVariable.set(term.value, (admittedPerVariable.get(term.value) ?? objectRange).meet(admitted));
        return true;
      case 'Quad':
        return admitted.has('Quad') && areConstantsAdmitted(term, admittedPerVariable);
      case 'DefaultGraph':
        // The default graph only occurs as graph
        return true;
      default:
        return admitted.has(term.termType);
    }
  });
}
