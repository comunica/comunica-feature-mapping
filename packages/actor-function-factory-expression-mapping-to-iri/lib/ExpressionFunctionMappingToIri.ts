import { ExpressionFunctionBase } from '@comunica/bus-function-factory';
import type { IEvalContext, TermExpression } from '@comunica/types';
import { NamedNode } from '@comunica/utils-expression-evaluator';
import type { IriValueEncoding } from '@comunica/utils-mapping';
import {
  concatenateMappingArguments,
  IRI_VALUE_ENCODERS,
  FUNCTION_MAPPING_TO_IRI,
} from '@comunica/utils-mapping';
import { resolve } from 'relative-to-absolute-iri';
import { IriValidationStrategy, validateIri } from 'validate-iri';

/**
 * A function that generates an IRI from the parts of its value, and fails the query if the result is not a valid IRI.
 * Its first argument is the base IRI, its second the encoding of referenced values (iri, uri or none),
 * and the next ones are the parts in order.
 * A part that is a variable is a referenced value, which is encoded; any other part, such as the fixed text
 * of a template, is inserted as is.
 * The iri encoding keeps non-ASCII characters, as for rml:IRI templates; uri encodes as ENCODE_FOR_URI,
 * as for rml:URI templates; none inserts the value as is, as for a reference.
 * It is the toIRI function of the RML algebra (https://arxiv.org/abs/2503.10385), fused with the concatenation
 * and encoding of the parts of a template, so that a template needs a single function call.
 */
export class ExpressionFunctionMappingToIri extends ExpressionFunctionBase {
  public static readonly FUNCTION_NAME = FUNCTION_MAPPING_TO_IRI;

  public constructor() {
    super({
      arity: Number.POSITIVE_INFINITY,
      operator: ExpressionFunctionMappingToIri.FUNCTION_NAME,
      apply: async({ args, mapping, exprEval }: IEvalContext): Promise<TermExpression> => {
        const encoding = (<TermExpression> args[1]).str();
        // The encoders are an object, of which the inherited members are no encoders
        if (!Object.hasOwn(IRI_VALUE_ENCODERS, encoding)) {
          throw new Error(`The IRI encoding '${encoding}' is not iri, uri or none`);
        }
        const encode = IRI_VALUE_ENCODERS[<IriValueEncoding> encoding];
        const value = await concatenateMappingArguments(args, 2, mapping, exprEval, encode);
        return new NamedNode(ExpressionFunctionMappingToIri.toIri(value, (<TermExpression> args[0]).str()));
      },
    });
  }

  /**
   * Resolve a value against a base IRI.
   * @param value An absolute or relative IRI.
   * @param baseIRI The IRI to resolve a relative IRI against.
   * @return The absolute IRI.
   * @throws Error if the result is not a valid IRI, which is not an expression error, so that it fails the query.
   */
  public static toIri(value: string, baseIRI: string): string {
    let iri: string;
    try {
      iri = resolve(value, baseIRI);
    } catch {
      throw new Error(`The mapping generates the relative IRI '${value}', which requires a base IRI`);
    }
    if (validateIri(iri, IriValidationStrategy.Pragmatic)) {
      throw new Error(`The mapping generates the invalid IRI '${iri}'`);
    }
    return iri;
  }
}
