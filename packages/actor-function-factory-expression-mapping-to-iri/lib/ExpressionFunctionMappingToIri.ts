import { ExpressionFunctionBase } from '@comunica/bus-function-factory';
import type { IEvalContext, TermExpression } from '@comunica/types';
import { NamedNode } from '@comunica/utils-expression-evaluator';
import type { IIriValueEncoding, IriValueEncoding } from '@comunica/utils-mapping';
import {
  concatenateMappingArguments,
  IRI_VALUE_ENCODINGS,
  FUNCTION_MAPPING_TO_IRI,
} from '@comunica/utils-mapping';
import { IriValidationStrategy, validateIri } from 'validate-iri';

/**
 * The scheme that an IRI starts with, by which an IRI that is not checked is taken to be absolute.
 */
const IRI_SCHEME = /^[a-z][\d+.a-z-]*:/iu;

/**
 * The characters of a URI, which are those of an IRI without the non-ASCII ucschar and iprivate of RFC 3987.
 */
const URI_CHARACTERS = /^[!-~]*$/u;

/**
 * Check if an IRI is a valid absolute IRI, or a valid absolute URI, which is an IRI of ASCII characters only.
 * @param iri The IRI.
 * @param checkAs If it must be an IRI or a URI.
 * @return If it is valid.
 */
function isValid(iri: string, checkAs: 'IRI' | 'URI'): boolean {
  return validateIri(iri, IriValidationStrategy.Pragmatic) === undefined &&
    (checkAs === 'IRI' || URI_CHARACTERS.test(iri));
}

/**
 * A function that generates an IRI from the parts of its value, and fails the query if the result is not valid for
 * its encoding.
 * Its first argument is the base IRI, its second the encoding (iri, uri, unencoded-iri, unencoded-uri or unsafe),
 * and the next ones are the parts in order.
 * A part that is a variable is a referenced value, which the iri and uri encodings encode; any other part, such as
 * the fixed text of a template, is inserted as is.
 * The iri encoding keeps non-ASCII characters, as for rml:IRI templates, and checks the result to be an IRI;
 * uri encodes as ENCODE_FOR_URI, as for rml:URI templates, and checks the result to be a URI;
 * unencoded-iri and unencoded-uri insert the value as is, as for a reference, and check the result likewise;
 * and unsafe inserts the value as is and leaves the result unchecked, as for rml:UnsafeIRI and rml:UnsafeURI.
 * It is the toIRI and toURI function of the RML algebra (https://arxiv.org/abs/2503.10385), fused with the
 * concatenation and encoding of the parts of a template, so that a template needs a single function call.
 */
export class ExpressionFunctionMappingToIri extends ExpressionFunctionBase {
  public static readonly FUNCTION_NAME = FUNCTION_MAPPING_TO_IRI;

  public constructor() {
    super({
      arity: Number.POSITIVE_INFINITY,
      operator: ExpressionFunctionMappingToIri.FUNCTION_NAME,
      apply: async({ args, mapping, exprEval }: IEvalContext): Promise<TermExpression> => {
        const encoding = (<TermExpression> args[1]).str();
        // The encodings are an object, of which the inherited members are no encodings
        if (!Object.hasOwn(IRI_VALUE_ENCODINGS, encoding)) {
          throw new Error(`The IRI encoding '${encoding}' is not one of ${Object.keys(IRI_VALUE_ENCODINGS).join(', ')}`);
        }
        const { encode, checkAs } = IRI_VALUE_ENCODINGS[<IriValueEncoding> encoding];
        const value = await concatenateMappingArguments(args, 2, mapping, exprEval, encode);
        const baseIRI = (<TermExpression> args[0]).str();
        return new NamedNode(ExpressionFunctionMappingToIri.toIri(value, baseIRI, checkAs));
      },
    });
  }

  /**
   * Make a value an absolute IRI, as the toIRI and toURI functions of the RML algebra and the term generation rules of
   * RML-Core: a value that is not valid by itself is prepended with the base IRI, which is not IRI resolution.
   * @param value An absolute or relative IRI.
   * @param baseIRI The IRI to prepend to a relative IRI.
   * @param checkAs If the result must be a valid absolute IRI or URI. If neither, only a value without scheme is
   *   taken to be relative.
   * @return The absolute IRI.
   * @throws Error if the result is not valid, which is not an expression error, so that it fails the query.
   */
  public static toIri(value: string, baseIRI: string, checkAs: IIriValueEncoding['checkAs']): string {
    // A value without scheme is no valid absolute IRI, so only one of both IRIs is ever checked if the result is valid
    const hasScheme = IRI_SCHEME.test(value);
    if (hasScheme && (!checkAs || isValid(value, checkAs))) {
      return value;
    }
    const iri = `${baseIRI}${value}`;
    if (checkAs && !isValid(iri, checkAs)) {
      // A value with a scheme is not valid by itself, whatever its base IRI is
      throw new Error(`The mapping generates the invalid ${checkAs} '${hasScheme ? value : iri}'`);
    }
    return iri;
  }
}
