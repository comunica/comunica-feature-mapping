import type { Algebra } from '@comunica/utils-algebra';
import { Algebra as AlgebraTypes, algebraUtils, isKnownSubType } from '@comunica/utils-algebra';
import type { KnownBinding, ReferenceKnownBindingGetter } from '@comunica/utils-mapping';
import { DF, getKnownBindings } from '@comunica/utils-mapping';
import { XSD_STRING } from '@traqula/algebra-rml-alpha';
import type { ReferenceFactsGetter } from './ReferenceFactsGetter';

/**
 * Replace the STR of a variable that a BIND or FILTER reads where it is known to be an xsd:string literal by that
 * variable, as the string value of such a literal is the literal itself: `sameTerm(?x, STR(?x))` holds, and where ?x
 * is unbound, both are.
 * @param operation An operation.
 * @param getReferenceFacts Gives what the reference formulation of a SOURCE operation declares about a reference.
 * @return The operation without those STR calls.
 */
export function dropStrOfStringLiterals<T extends Algebra.Operation>(
  operation: T,
  getReferenceFacts: ReferenceFactsGetter,
): T {
  const getReferenceKnownBinding: ReferenceKnownBindingGetter = (mappingSource, reference) => {
    const { naturalDatatype } = getReferenceFacts(mappingSource, reference);
    return naturalDatatype === undefined ?
      undefined :
        { termKind: DF.literal('', DF.namedNode(naturalDatatype)), words: [[ undefined ]]};
  };
  const withoutStrOf = (expression: Algebra.Expression, input: Algebra.Operation): Algebra.Expression => {
    const knownBindings = getKnownBindings(input, getReferenceKnownBinding);
    return <Algebra.Expression> algebraUtils.mapOperationSub(expression, {}, {
      [AlgebraTypes.Types.EXPRESSION]: {
        [AlgebraTypes.ExpressionTypes.OPERATOR]: {
          transform(call) {
            const [ argument ] = call.args;
            const isStrOfStringLiteral = call.operator === 'str' &&
              isKnownSubType(argument, AlgebraTypes.ExpressionTypes.TERM) &&
              argument.term.termType === 'Variable' && isStringLiteral(knownBindings.get(argument.term.value));
            return isStrOfStringLiteral ? argument : call;
          },
        },
      },
    });
  };
  return <T> algebraUtils.mapOperation(operation, {
    [AlgebraTypes.Types.EXTEND]: {
      transform: extend => ({ ...extend, expression: withoutStrOf(extend.expression, extend.input) }),
    },
    [AlgebraTypes.Types.FILTER]: {
      transform: filter => ({ ...filter, expression: withoutStrOf(filter.expression, filter.input) }),
    },
  });
}

/**
 * Check if a value is known to be an xsd:string literal.
 * @param knownBinding What the value is known to be bound to, if anything.
 * @return If every term it may be is an xsd:string literal.
 */
function isStringLiteral(knownBinding: KnownBinding | undefined): boolean {
  return knownBinding !== undefined && 'termKind' in knownBinding && knownBinding.termKind.termType === 'Literal' &&
    knownBinding.termKind.language === '' && knownBinding.termKind.datatype.value === XSD_STRING;
}
