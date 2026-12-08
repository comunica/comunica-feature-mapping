import { ExpressionFunctionBase } from '@comunica/bus-function-factory';
import type { IEvalContext, TermExpression } from '@comunica/types';
import { NamedNode } from '@comunica/utils-expression-evaluator';
import type { IriValueEncoding } from '@comunica/utils-mapping';
import {
  concatenateMappingArguments,
  IRI_VALUE_ENCODERS,
  FUNCTION_MAPPING_TO_IRI,
} from '@comunica/utils-mapping';
import { IriValidationStrategy, validateIri } from 'validate-iri';

/**
 * The scheme that an IRI starts with, by which an IRI that is not checked is taken to be absolute.
 */
const IRI_SCHEME = /^[a-z][\d+.a-z-]*:/iu;

/**
 * A function that generates an IRI from the parts of its value, and fails the query if the result is not a valid IRI.
 * Its first argument is the base IRI, its second the encoding of referenced values (iri, uri, none or unsafe),
 * and the next ones are the parts in order.
 * A part that is a variable is a referenced value, which is encoded; any other part, such as the fixed text
 * of a template, is inserted as is.
 * The iri encoding keeps non-ASCII characters, as for rml:IRI templates; uri encodes as ENCODE_FOR_URI,
 * as for rml:URI templates; none inserts the value as is, as for a reference; and so does unsafe, which also leaves
 * the IRI unchecked, as for rml:UnsafeIRI.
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
          throw new Error(`The IRI encoding '${encoding}' is not iri, uri, none or unsafe`);
        }
        const encode = IRI_VALUE_ENCODERS[<IriValueEncoding> encoding];
        const value = await concatenateMappingArguments(args, 2, mapping, exprEval, encode);
        const baseIRI = (<TermExpression> args[0]).str();
        return new NamedNode(ExpressionFunctionMappingToIri.toIri(value, baseIRI, encoding !== 'unsafe'));
      },
    });
  }

  /**
   * Make a value an absolute IRI, as the toIRI function of the RML algebra and the term generation rules of RML-Core:
   * a value that is not a valid IRI by itself is prepended with the base IRI, which is not IRI resolution.
   * @param value An absolute or relative IRI.
   * @param baseIRI The IRI to prepend to a relative IRI.
   * @param isChecked If the result must be a valid IRI. If not, a value without scheme is taken to be relative.
   * @return The absolute IRI.
   * @throws Error if the result is not a valid IRI, which is not an expression error, so that it fails the query.
   */
  public static toIri(value: string, baseIRI: string, isChecked = true): string {
    if (!isChecked) {
      return IRI_SCHEME.test(value) ? value : `${baseIRI}${value}`;
    }
    const isValid = (iri: string): boolean => validateIri(iri, IriValidationStrategy.Pragmatic) === undefined;
    if (isValid(value)) {
      return value;
    }
    const iri = `${baseIRI}${value}`;
    if (!isValid(iri)) {
      throw new Error(`The mapping generates the invalid IRI '${iri}'`);
    }
    return iri;
  }
}
