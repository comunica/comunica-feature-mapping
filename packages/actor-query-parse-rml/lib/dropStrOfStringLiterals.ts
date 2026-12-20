import type { Algebra } from '@comunica/utils-algebra';
import { Algebra as AlgebraTypes, algebraUtils, isKnownSubType } from '@comunica/utils-algebra';
import { getMappingSources } from '@comunica/utils-mapping';
import { XSD_STRING } from '@traqula/algebra-rml-alpha';
import type { ReferenceFactsGetter } from './ReferenceFactsGetter';

/**
 * Replace the STR of a variable that only holds xsd:string literals by that variable, as the string value of such a
 * literal is the literal itself: `sameTerm(?x, STR(?x))` holds, and where ?x is unbound, both are.
 * @param operation A lowered operation, in which each variable of a SOURCE operation is bound by that operation only.
 * @param getReferenceFacts Gives what the reference formulation of a SOURCE operation declares about a reference.
 * @return The operation without those STR calls.
 */
export function dropStrOfStringLiterals<T extends Algebra.Operation>(
  operation: T,
  getReferenceFacts: ReferenceFactsGetter,
): T {
  const stringLiteralVariableNames = getStringLiteralVariableNames(operation, getReferenceFacts);
  if (stringLiteralVariableNames.size === 0) {
    return operation;
  }
  return <T> algebraUtils.mapOperationSub(operation, {}, {
    [AlgebraTypes.Types.EXPRESSION]: {
      [AlgebraTypes.ExpressionTypes.OPERATOR]: {
        transform(call) {
          const [ argument ] = call.args;
          const isStrOfStringLiteral = call.operator === 'str' &&
            isKnownSubType(argument, AlgebraTypes.ExpressionTypes.TERM) &&
            argument.term.termType === 'Variable' && stringLiteralVariableNames.has(argument.term.value);
          return isStrOfStringLiteral ? argument : call;
        },
      },
    },
  });
}

/**
 * Get the variables that SOURCE operations only bind to xsd:string literals.
 * @param operation An operation.
 * @param getReferenceFacts Gives what the reference formulation of a SOURCE operation declares about a reference.
 * @return The variables of references whose values are all xsd:string literals, without those that a SOURCE operation
 *   also binds to other values.
 */
function getStringLiteralVariableNames(operation: Algebra.Operation, getReferenceFacts: ReferenceFactsGetter):
Set<string> {
  const stringLiteralVariableNames = new Set<string>();
  const otherVariableNames = new Set<string>();
  for (const mappingSource of getMappingSources(operation)) {
    for (const { variable, reference } of mappingSource.references) {
      const isStringLiteral = getReferenceFacts(mappingSource, reference).naturalDatatype === XSD_STRING;
      (isStringLiteral ? stringLiteralVariableNames : otherVariableNames).add(variable.value);
    }
    // The position of a record is an xsd:integer
    if (mappingSource.recordVariable) {
      otherVariableNames.add(mappingSource.recordVariable.value);
    }
  }
  return new Set([ ...stringLiteralVariableNames ].filter(name => !otherVariableNames.has(name)));
}
