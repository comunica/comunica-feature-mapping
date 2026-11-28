import { ExpressionFunctionBase } from '@comunica/bus-function-factory';
import type { IEvalContext, TermExpression } from '@comunica/types';
import { ExpressionType } from '@comunica/types';
import { NamedNode } from '@comunica/utils-expression-evaluator';
import { FUNCTION_RML_TO_IRI } from '@comunica/utils-rml';
import { resolve } from 'relative-to-absolute-iri';
import { IriValidationStrategy, validateIri } from 'validate-iri';
import { encodeForIri } from './encodeForIri';

/**
 * A function that generates an IRI from the parts of its value, and fails the query if the result is not a valid IRI.
 * Its first argument is the base IRI, and the next ones are the parts in order.
 * A part that is a variable is a reference in a template, of which the value is percent-encoded.
 * Any other part is inserted as is, such as the fixed text of a template or the value of a reference.
 * It is the toIRI function of the RML algebra (https://arxiv.org/abs/2503.10385), fused with the concatenation
 * and encoding of the parts of a template, so that a template needs a single function call.
 */
export class ExpressionFunctionRmlToIri extends ExpressionFunctionBase {
  public static readonly FUNCTION_NAME = FUNCTION_RML_TO_IRI;

  public constructor() {
    super({
      arity: Number.POSITIVE_INFINITY,
      operator: ExpressionFunctionRmlToIri.FUNCTION_NAME,
      apply: async({ args, mapping, exprEval }: IEvalContext): Promise<TermExpression> => {
        let value = '';
        for (let index = 1; index < args.length; index++) {
          const part = args[index];
          // Terms and variables are read without the asynchronous evaluation of nested expressions
          const term = exprEval.evaluateDirectly?.(part, mapping) ??
            await exprEval.evaluatorExpressionEvaluation(part, mapping);
          value += part.expressionType === ExpressionType.Variable ? encodeForIri(term.str()) : term.str();
        }
        return new NamedNode(ExpressionFunctionRmlToIri.toIri(value, (<TermExpression> args[0]).str()));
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
      throw new Error(`The RML mapping generates the relative IRI '${value}', which requires a base IRI`);
    }
    if (validateIri(iri, IriValidationStrategy.Pragmatic)) {
      throw new Error(`The RML mapping generates the invalid IRI '${iri}'`);
    }
    return iri;
  }
}
