import { ExpressionFunctionBase } from '@comunica/bus-function-factory';
import type { IEvalContext, TermExpression } from '@comunica/types';
import { LangStringLiteral } from '@comunica/utils-expression-evaluator';
import { concatenateMappingArguments, FUNCTION_MAPPING_TO_LANGSTR, toLanguageTag } from '@comunica/utils-mapping';

/**
 * A function that generates a language-tagged string from its language tag and the parts of its value,
 * and fails the query if the language tag is not well-formed.
 * Its first argument is the language tag, and the next ones are the parts in order, of which the string values
 * are concatenated, such as the fixed text and referenced values of a template.
 * It replaces STRLANG over a CONCAT of STR calls, so that a literal needs a single function call.
 */
export class ExpressionFunctionMappingToLangstr extends ExpressionFunctionBase {
  public static readonly FUNCTION_NAME = FUNCTION_MAPPING_TO_LANGSTR;

  public constructor() {
    super({
      arity: Number.POSITIVE_INFINITY,
      operator: ExpressionFunctionMappingToLangstr.FUNCTION_NAME,
      apply: async({ args, mapping, exprEval }: IEvalContext): Promise<TermExpression> => {
        const language = toLanguageTag((exprEval.evaluateDirectly?.(args[0], mapping) ??
          await exprEval.evaluatorExpressionEvaluation(args[0], mapping)).str());
        const value = await concatenateMappingArguments(args, 1, mapping, exprEval);
        return new LangStringLiteral(value, language);
      },
    });
  }
}
