import { TermFunctionRmlEncodeForIri, TermFunctionRmlToIri } from '@comunica/actor-function-factory-term-rml-iri';
import { ExpressionFunctionBase } from '@comunica/bus-function-factory';
import type { IEvalContext, TermExpression } from '@comunica/types';
import { ExpressionType } from '@comunica/types';
import { NamedNode } from '@comunica/utils-expression-evaluator';
import { FUNCTION_RML_TEMPLATE_IRI } from '@comunica/utils-rml';

/**
 * A function that generates the IRI of an RML template in a single call.
 * Its first argument is the base IRI, and the next ones are the parts of the template in order:
 * a term is fixed text, and a variable is a reference of which the value is percent-encoded.
 * It gives the same IRI as the to-iri function over a CONCAT of the parts with encoded references.
 */
export class ExpressionFunctionRmlTemplateIri extends ExpressionFunctionBase {
  public static readonly FUNCTION_NAME = FUNCTION_RML_TEMPLATE_IRI;

  public constructor() {
    super({
      arity: Number.POSITIVE_INFINITY,
      operator: ExpressionFunctionRmlTemplateIri.FUNCTION_NAME,
      apply: async({ args, mapping, exprEval }: IEvalContext): Promise<TermExpression> => {
        const [ baseIRI, ...parts ] = args;
        let value = '';
        for (const part of parts) {
          // Terms and variables are read without the asynchronous evaluation of nested expressions
          const term = exprEval.evaluateDirectly?.(part, mapping) ??
            await exprEval.evaluatorExpressionEvaluation(part, mapping);
          value += part.expressionType === ExpressionType.Variable ?
            TermFunctionRmlEncodeForIri.encodeForIri(term.str()) :
            term.str();
        }
        return new NamedNode(TermFunctionRmlToIri.toIri(value, (<TermExpression> baseIRI).str()));
      },
    });
  }
}
