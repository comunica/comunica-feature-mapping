import { ExpressionFunctionBase } from '@comunica/bus-function-factory';
import type { IEvalContext, TermExpression } from '@comunica/types';
import { ExpressionType } from '@comunica/types';
import { LangStringLiteral } from '@comunica/utils-expression-evaluator';
import {
  concatenateRmlArguments,
  FUNCTION_RML_TO_LANGSTR,
  RML_LANGUAGE_TAG,
} from '@comunica/utils-rml';

/**
 * A function that generates a language-tagged string from its language tag and the parts of its value,
 * and fails the query if the language tag is not well-formed.
 * Its first argument is the language tag, and the next ones are the parts in order, of which the string values
 * are concatenated, such as the fixed text and referenced values of a template.
 * It replaces STRLANG over a CONCAT of STR calls, so that a literal needs a single function call.
 */
export class ExpressionFunctionRmlToLangstr extends ExpressionFunctionBase {
  public static readonly FUNCTION_NAME = FUNCTION_RML_TO_LANGSTR;

  public constructor() {
    super({
      arity: Number.POSITIVE_INFINITY,
      operator: ExpressionFunctionRmlToLangstr.FUNCTION_NAME,
      apply: async({ args, mapping, exprEval }: IEvalContext): Promise<TermExpression> => {
        const language = (exprEval.evaluateDirectly?.(args[0], mapping) ??
          await exprEval.evaluatorExpressionEvaluation(args[0], mapping)).str();
        // A constant tag was checked when the mapping was read.
        // Like an invalid IRI, an invalid tag is not an expression error, so that it fails the query instead of a term.
        if (args[0].expressionType !== ExpressionType.Term && !RML_LANGUAGE_TAG.test(language)) {
          throw new Error(`The RML mapping generates the language tag '${language}', which is not well-formed`);
        }
        const value = await concatenateRmlArguments(args, 1, mapping, exprEval);
        return new LangStringLiteral(value, language.toLowerCase());
      },
    });
  }
}
