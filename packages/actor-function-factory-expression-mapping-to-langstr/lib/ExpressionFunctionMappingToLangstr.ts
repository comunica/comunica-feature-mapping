import { ExpressionFunctionBase } from '@comunica/bus-function-factory';
import type { IEvalContext, TermExpression } from '@comunica/types';
import type { AlgebraFactory } from '@comunica/utils-algebra';
import { Algebra, isKnownSubType } from '@comunica/utils-algebra';
import { LangStringLiteral, TypeURL } from '@comunica/utils-expression-evaluator';
import type { IShapedExpressionFunction, ITermShape } from '@comunica/utils-mapping';
import {
  concatenateMappingArguments,
  createTermShape,
  describeMappingArguments,
  FUNCTION_MAPPING_TO_LANGSTR,
  WELL_FORMED_LANGUAGE_TAG,
} from '@comunica/utils-mapping';

/**
 * A function that generates a language-tagged string from its language tag and the parts of its value,
 * and fails the query if the language tag is not well-formed.
 * Its first argument is the language tag, and the next ones are the parts in order, of which the string values
 * are concatenated, such as the fixed text and referenced values of a template.
 * It replaces STRLANG over a CONCAT of STR calls, so that a literal needs a single function call.
 */
export class ExpressionFunctionMappingToLangstr extends ExpressionFunctionBase implements IShapedExpressionFunction {
  public static readonly FUNCTION_NAME = FUNCTION_MAPPING_TO_LANGSTR;

  public constructor() {
    super({
      arity: Number.POSITIVE_INFINITY,
      operator: ExpressionFunctionMappingToLangstr.FUNCTION_NAME,
      apply: async({ args, mapping, exprEval }: IEvalContext): Promise<TermExpression> => {
        const language = (exprEval.evaluateDirectly?.(args[0], mapping) ??
          await exprEval.evaluatorExpressionEvaluation(args[0], mapping)).str();
        // Like an invalid IRI, an invalid tag is not an expression error, so that it fails the query instead of a term
        if (!WELL_FORMED_LANGUAGE_TAG.test(language)) {
          throw new Error(`The mapping generates the language tag '${language}', which is not well-formed`);
        }
        const value = await concatenateMappingArguments(args, 1, mapping, exprEval);
        return new LangStringLiteral(value, language.toLowerCase());
      },
    });
  }

  /**
   * Describe the language-tagged string of a call: its language tag if that is a constant, and its parts as its
   * lexical form. `to-langstr("en", ?x)` is a string in `en` of one hole.
   * @param args The arguments of the call: the language tag, and the parts of the value.
   * @param algebraFactory The factory to create the expressions of the holes with.
   * @return The shape of the language-tagged string.
   */
  public describeCallShape(args: Algebra.Expression[], algebraFactory: AlgebraFactory): ITermShape {
    const [ language, ...parts ] = args;
    const constantLanguage = isKnownSubType(language, Algebra.ExpressionTypes.TERM) &&
      language.term.termType === 'Literal' ?
      language.term.value.toLowerCase() :
      undefined;
    return createTermShape(
      { termType: 'Literal', datatype: TypeURL.RDF_LANG_STRING, language: constantLanguage },
      describeMappingArguments(parts, algebraFactory),
    );
  }
}
