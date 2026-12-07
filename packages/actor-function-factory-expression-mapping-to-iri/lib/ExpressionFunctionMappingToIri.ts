import { ExpressionFunctionBase } from '@comunica/bus-function-factory';
import type { IEvalContext, TermExpression } from '@comunica/types';
import { NamedNode } from '@comunica/utils-expression-evaluator';
import { concatenateMappingArguments, FUNCTION_MAPPING_TO_IRI } from '@comunica/utils-mapping';
import { resolve } from 'relative-to-absolute-iri';
import { IriValidationStrategy, validateIri } from 'validate-iri';

/**
 * A function that generates the IRI of the concatenated string values of its parts, resolved against its base IRI,
 * which is the toIRI function of the RML algebra (https://arxiv.org/abs/2503.10385).
 * Its first argument is the base IRI, and it fails the query if the result is not a valid IRI.
 */
export class ExpressionFunctionMappingToIri extends ExpressionFunctionBase {
  public static readonly FUNCTION_NAME = FUNCTION_MAPPING_TO_IRI;

  public constructor() {
    super({
      arity: Number.POSITIVE_INFINITY,
      operator: ExpressionFunctionMappingToIri.FUNCTION_NAME,
      apply: async({ args, mapping, exprEval }: IEvalContext): Promise<TermExpression> => {
        const value = await concatenateMappingArguments(args, 1, mapping, exprEval);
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
