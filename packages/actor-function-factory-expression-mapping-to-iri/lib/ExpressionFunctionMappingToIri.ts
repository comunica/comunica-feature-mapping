import { ExpressionFunctionBase } from '@comunica/bus-function-factory';
import type { IEvalContext, TermExpression } from '@comunica/types';
import { NamedNode } from '@comunica/utils-expression-evaluator';
import type { IriValueEncoding } from '@comunica/utils-mapping';
import {
  concatenateMappingArguments,
  IRI_VALUE_ENCODINGS,
  FUNCTION_MAPPING_TO_IRI,
  toAbsoluteIri,
} from '@comunica/utils-mapping';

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
        return new NamedNode(toAbsoluteIri(value, baseIRI, checkAs));
      },
    });
  }
}
