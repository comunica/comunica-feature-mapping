import { ExpressionFunctionBase } from '@comunica/bus-function-factory';
import { KeysExpressionEvaluator, KeysInitQuery } from '@comunica/context-entries';
import type { ComunicaDataFactory, IEvalContext, TermExpression } from '@comunica/types';
import { StringLiteral, TermTransformer, TypeURL } from '@comunica/utils-expression-evaluator';
import { concatenateRmlArguments, evaluateRmlArgument, FUNCTION_RML_TO_LITERAL } from '@comunica/utils-rml';

/**
 * A function that generates a literal from its datatype and the parts of its value.
 * Its first argument is the datatype IRI, and the next ones are the parts in order, of which the string values
 * are concatenated, such as the fixed text and referenced values of a template.
 * It replaces STRDT over a CONCAT of STR calls, so that a literal needs a single function call.
 */
export class ExpressionFunctionRmlToLiteral extends ExpressionFunctionBase {
  public static readonly FUNCTION_NAME = FUNCTION_RML_TO_LITERAL;

  public constructor() {
    super({
      arity: Number.POSITIVE_INFINITY,
      operator: ExpressionFunctionRmlToLiteral.FUNCTION_NAME,
      apply: async({ args, mapping, exprEval }: IEvalContext): Promise<TermExpression> => {
        const datatype = await evaluateRmlArgument(args[0], mapping, exprEval);
        const value = await concatenateRmlArguments(args, 1, mapping, exprEval);
        if (datatype.str() === TypeURL.XSD_STRING) {
          return new StringLiteral(value);
        }
        // The literal gets the typed value of its datatype, as STRDT gives it
        const dataFactory: ComunicaDataFactory = exprEval.context.getSafe(KeysInitQuery.dataFactory);
        return new TermTransformer(exprEval.context.getSafe(KeysExpressionEvaluator.superTypeProvider))
          .transformLiteral(dataFactory.literal(value, dataFactory.namedNode(datatype.str())));
      },
    });
  }
}
