import { algebraUtils } from '@comunica/utils-algebra';
import type { TransformationContext } from '@comunica/utils-mapping';
import {
  collectVariableNames,
  cpMetaOf,
  expressionsEvaluatedBy,
  isStableExpression,
  termReadVariableNames,
} from '@comunica/utils-mapping';
import { Algebra } from '@traqula/algebra-transformations-1-2';
import { someTermsNested } from 'rdf-terms';

/**
 * What the operations around a join make of its solutions.
 */
export interface JoinContext {
  /**
   * If only the set of its solutions matters.
   */
  isSet: boolean;
  /**
   * The variables whose terms matter beyond their string values, or undefined if all of them may.
   */
  termReadNames?: ReadonlySet<string>;
}

/**
 * The operations whose set of solutions only depends on the sets of solutions of their inputs.
 */
const SET_PRESERVING_TYPES = new Set<string>([
  Algebra.Types.CONSTRUCT,
  Algebra.Types.EXTEND,
  Algebra.Types.FILTER,
  Algebra.Types.GRAPH,
  Algebra.Types.JOIN,
  Algebra.Types.LEFT_JOIN,
  Algebra.Types.MINUS,
  Algebra.Types.ORDER_BY,
  Algebra.Types.PROJECT,
  Algebra.Types.UNION,
]);

/**
 * Get the context of each join in an operation, top-down.
 * @param c The context, with the binding analysis.
 * @param operation The operation.
 * @return The context of each join.
 */
export function getJoinContexts(
  c: TransformationContext,
  operation: Algebra.Operation,
): Map<Algebra.Operation, JoinContext> {
  const contexts = new Map<Algebra.Operation, JoinContext>();
  const visit = (current: Algebra.Operation, isSet: boolean, termReadNames?: ReadonlySet<string>): void => {
    const isInputSet = current.type === Algebra.Types.DISTINCT || current.type === Algebra.Types.REDUCED ||
      (isSet && preservesSets(c, current));
    if (current.type === Algebra.Types.JOIN) {
      contexts.set(current, { isSet: isInputSet, termReadNames });
    }
    const inputTermReadNames = getInputTermReadNames(c, current, termReadNames);
    for (const input of algebraUtils.getSubOperations(current)) {
      visit(<Algebra.Operation> input, isInputSet, inputTermReadNames);
    }
  };
  visit(operation, false);
  return contexts;
}

/**
 * Check if the set of solutions of an operation only depends on the sets of solutions of its inputs: its type does,
 * its expressions are stable, and its construct template mints no blank nodes, which are fresh per solution.
 * @param c The context, with the transformer.
 * @param operation The operation.
 * @return If it does.
 */
function preservesSets(c: TransformationContext, operation: Algebra.Operation): boolean {
  return SET_PRESERVING_TYPES.has(operation.type) &&
    expressionsEvaluatedBy(operation).every(expression => isStableExpression(c, expression)) &&
    (operation.type !== Algebra.Types.CONSTRUCT ||
      !operation.template.some(quad => someTermsNested(quad, term => term.termType === 'BlankNode')));
}

/**
 * Get the variables of the inputs of an operation whose terms matter beyond their string values: those it outputs
 * that matter, those its expressions read so, and those its inputs join on.
 * @param c The context, with the binding analysis.
 * @param operation The operation.
 * @param termReadNames The variables of the operation whose terms matter, or undefined for all.
 * @return The variables of its inputs whose terms matter, or undefined for all.
 */
function getInputTermReadNames(
  c: TransformationContext,
  operation: Algebra.Operation,
  termReadNames?: ReadonlySet<string>,
): ReadonlySet<string> | undefined {
  switch (operation.type) {
    case Algebra.Types.PROJECT:
      return new Set(operation.variables
        .map(variable => variable.value)
        .filter(name => !termReadNames || termReadNames.has(name)));
    case Algebra.Types.CONSTRUCT:
      return collectVariableNames(c.astTransformer, operation.template);
    case Algebra.Types.EXTEND:
      return termReadNames && new Set([
        ...[ ...termReadNames ].filter(name => name !== operation.variable.value),
        ...termReadNames.has(operation.variable.value) ? termReadVariableNames(operation.expression) : [],
      ]);
    case Algebra.Types.FILTER:
    case Algebra.Types.ORDER_BY:
    case Algebra.Types.SLICE:
    case Algebra.Types.UNION:
      return termReadNames && new Set([
        ...termReadNames,
        ...expressionsEvaluatedBy(operation).flatMap(expression => [ ...termReadVariableNames(expression) ]),
      ]);
    case Algebra.Types.JOIN:
    case Algebra.Types.LEFT_JOIN:
    case Algebra.Types.MINUS: {
      // Operands join on the terms of the variables they share
      const operandNames = operation.input.map(input => [ ...cpMetaOf(c, input).vRanges.keys() ]);
      const sharedNames = operandNames.flat()
        .filter((name, index, names) => names.indexOf(name) !== index);
      return termReadNames && new Set([
        ...termReadNames,
        ...sharedNames,
        ...expressionsEvaluatedBy(operation).flatMap(expression => [ ...termReadVariableNames(expression) ]),
      ]);
    }
    default:
      return undefined;
  }
}
