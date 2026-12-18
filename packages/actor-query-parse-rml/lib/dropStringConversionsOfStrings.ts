import type { Algebra } from '@comunica/utils-algebra';
import { Algebra as AlgebraTypes, algebraUtils, isKnownSubType } from '@comunica/utils-algebra';
import { getMappingSources } from '@comunica/utils-mapping';
import { XSD_STRING } from '@traqula/algebra-rml-alpha';
import type { ReferenceDescriber } from './ReferenceDescriber';

/**
 * Replace the STR of a variable that only holds xsd:string literals by that variable.
 *
 * STR gives the string value of a term as an xsd:string, and the string value of an xsd:string literal is its
 * lexical form, so `sameTerm(?x, STR(?x))` holds for such a variable. Where ?x is unbound, both are.
 *
 * @param operation A lowered operation, in which each variable of a SOURCE operation is bound by that operation only.
 * @param describeReference Gives what the reference formulation of a SOURCE operation declares about a reference.
 * @return The operation without those conversions.
 */
export function dropStringConversionsOfStrings<T extends Algebra.Operation>(
  operation: T,
  describeReference: ReferenceDescriber,
): T {
  const stringVariableNames = getStringVariableNames(operation, describeReference);
  if (stringVariableNames.size === 0) {
    return operation;
  }
  return <T> algebraUtils.mapOperationSub(operation, {}, {
    [AlgebraTypes.Types.EXPRESSION]: {
      [AlgebraTypes.ExpressionTypes.OPERATOR]: {
        transform(call) {
          const [ argument ] = call.args;
          const isStringConversionOfString = call.operator === 'str' &&
            isKnownSubType(argument, AlgebraTypes.ExpressionTypes.TERM) &&
            argument.term.termType === 'Variable' && stringVariableNames.has(argument.term.value);
          return isStringConversionOfString ? argument : call;
        },
      },
    },
  });
}

/**
 * Get the variables that SOURCE operations only bind to xsd:string literals.
 * @param operation An operation.
 * @param describeReference Gives what the reference formulation of a SOURCE operation declares about a reference.
 * @return The variables of references whose values are all xsd:string literals, without those that a SOURCE operation
 *   also binds to other values.
 */
export function getStringVariableNames(operation: Algebra.Operation, describeReference: ReferenceDescriber):
Set<string> {
  const stringVariableNames = new Set<string>();
  const otherVariableNames = new Set<string>();
  for (const mappingSource of getMappingSources(operation)) {
    for (const { variable, reference } of mappingSource.references) {
      const isString = describeReference(mappingSource, reference).valueDatatype === XSD_STRING;
      (isString ? stringVariableNames : otherVariableNames).add(variable.value);
    }
    // The position of a record is an xsd:integer
    if (mappingSource.recordVariable) {
      otherVariableNames.add(mappingSource.recordVariable.value);
    }
  }
  return new Set([ ...stringVariableNames ].filter(name => !otherVariableNames.has(name)));
}
