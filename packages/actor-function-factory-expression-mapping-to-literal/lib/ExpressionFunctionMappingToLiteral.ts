import { ExpressionFunctionBase } from '@comunica/bus-function-factory';
import { KeysExpressionEvaluator, KeysInitQuery } from '@comunica/context-entries';
import type { IEvalContext, TermExpression } from '@comunica/types';
import { TermTransformer } from '@comunica/utils-expression-evaluator';
import {
  checkLiteralDatatype,
  checkLiteralLexicalForm,
  concatenateMappingArguments,
  FUNCTION_MAPPING_TO_LITERAL,
} from '@comunica/utils-mapping';

/**
 * A function that generates a literal from its datatype and the parts of its value.
 * Its first argument is the datatype IRI, and the next ones are the parts in order, of which the string values
 * are concatenated, such as the fixed text and referenced values of a template.
 * Like STRDT, it parses the typed value, so that operators such as = compare it by value,
 * and it fails the query on an ill-typed literal of a datatype that RML validates.
 * It replaces STRDT over a CONCAT of STR calls, so that a literal needs a single function call.
 */
export class ExpressionFunctionMappingToLiteral extends ExpressionFunctionBase {
  public static readonly FUNCTION_NAME = FUNCTION_MAPPING_TO_LITERAL;

  public constructor() {
    super({
      arity: Number.POSITIVE_INFINITY,
      operator: ExpressionFunctionMappingToLiteral.FUNCTION_NAME,
      apply: async({ args, mapping, exprEval }: IEvalContext): Promise<TermExpression> => {
        const datatype = (exprEval.evaluateDirectly?.(args[0], mapping) ??
          await exprEval.evaluatorExpressionEvaluation(args[0], mapping)).str();
        checkLiteralDatatype(datatype);
        const value = await concatenateMappingArguments(args, 1, mapping, exprEval);
        // The value is the natural lexical form of the source, which RML-Core does not convert to the datatype
        // (https://w3id.org/rml/core/spec#datatype-override-mapping-of-source-values): a JSON number 1.5 is the
        // xsd:double 1.5E0, which is thus ill-typed as an xsd:decimal
        checkLiteralLexicalForm(value, datatype);
        // Parsed as a literal of the query is, which keeps its lexical form
        const dataFactory = exprEval.context.getSafe(KeysInitQuery.dataFactory);
        return new TermTransformer(exprEval.context.getSafe(KeysExpressionEvaluator.superTypeProvider))
          .transformLiteral(dataFactory.literal(value, dataFactory.namedNode(datatype)));
      },
    });
  }
}
