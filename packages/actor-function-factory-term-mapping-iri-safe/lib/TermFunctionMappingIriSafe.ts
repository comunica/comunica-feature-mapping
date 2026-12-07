import { TermFunctionBase } from '@comunica/bus-function-factory';
import type { Term } from '@comunica/utils-expression-evaluator';
import { declare, StringLiteral } from '@comunica/utils-expression-evaluator';
import { FUNCTION_MAPPING_IRI_SAFE } from '@comunica/utils-mapping';
import { encodeForIri } from './encodeForIri';

/**
 * A function that percent-encodes the string value of its argument outside the iunreserved characters of an IRI.
 * It computes the iriSafe function of the RML algebra, which an rml:IRI template applies to its referenced values.
 */
export class TermFunctionMappingIriSafe extends TermFunctionBase {
  public static readonly FUNCTION_NAME = FUNCTION_MAPPING_IRI_SAFE;

  public constructor() {
    super({
      arity: 1,
      operator: TermFunctionMappingIriSafe.FUNCTION_NAME,
      overloads: declare(TermFunctionMappingIriSafe.FUNCTION_NAME)
        .onTerm1(() => (term: Term) => new StringLiteral(encodeForIri(term.str())))
        .collect(),
    });
  }
}
