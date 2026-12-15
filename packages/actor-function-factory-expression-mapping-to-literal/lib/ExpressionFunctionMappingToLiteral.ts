import { ExpressionFunctionBase } from '@comunica/bus-function-factory';
import type { IEvalContext, TermExpression } from '@comunica/types';
import type { AlgebraFactory } from '@comunica/utils-algebra';
import { Algebra, isKnownSubType } from '@comunica/utils-algebra';
import { Literal, StringLiteral, TypeURL } from '@comunica/utils-expression-evaluator';
import type { IShapedExpressionFunction, ISimplifiableExpressionFunction, ITermShape } from '@comunica/utils-mapping';
import {
  concatenateMappingArguments,
  createTermShape,
  describeMappingArguments,
  FUNCTION_MAPPING_TO_LITERAL,
} from '@comunica/utils-mapping';
import { isWellTyped } from './LexicalSpace';

/**
 * A function that generates a literal from its datatype and the parts of its value.
 * Its first argument is the datatype IRI, and the next ones are the parts in order, of which the string values
 * are concatenated, such as the fixed text and referenced values of a template.
 * Unlike STRDT, it does not parse the typed value, as RML only serializes the literals it generates,
 * but it fails the query on an ill-typed literal of a datatype that RML validates.
 * It replaces STRDT over a CONCAT of STR calls, so that a literal needs a single function call.
 */
export class ExpressionFunctionMappingToLiteral extends ExpressionFunctionBase
  implements ISimplifiableExpressionFunction, IShapedExpressionFunction {
  public static readonly FUNCTION_NAME = FUNCTION_MAPPING_TO_LITERAL;

  public constructor() {
    super({
      arity: Number.POSITIVE_INFINITY,
      operator: ExpressionFunctionMappingToLiteral.FUNCTION_NAME,
      apply: async({ args, mapping, exprEval }: IEvalContext): Promise<TermExpression> => {
        const datatype = (exprEval.evaluateDirectly?.(args[0], mapping) ??
          await exprEval.evaluatorExpressionEvaluation(args[0], mapping)).str();
        // Like an invalid IRI, this is not an expression error, so that it fails the query instead of a term
        if (datatype === TypeURL.RDF_LANG_STRING) {
          throw new Error(`The mapping generates the datatype <${datatype}>, which requires a language tag`);
        }
        const value = await concatenateMappingArguments(args, 1, mapping, exprEval);
        // The value is the natural lexical form of the source, which RML-Core does not convert to the datatype
        // (https://w3id.org/rml/core/spec#datatype-override-mapping-of-source-values): a JSON number 1.5 is the
        // xsd:double 1.5E0, which is thus ill-typed as an xsd:decimal
        if (!isWellTyped(value, datatype)) {
          throw new Error(`The mapping generates the ill-typed literal "${value}"^^<${datatype}>`);
        }
        // The value is only serialized, so it is not parsed into the typed value of its datatype
        return datatype === TypeURL.XSD_STRING ? new StringLiteral(value) : new Literal(value, datatype);
      },
    });
  }

  /**
   * Simplify an xsd:string of one part into the STR of that part: `to-literal(xsd:string, ?x)` is `STR(?x)`.
   * Both give the string value of the part as an xsd:string, which is always well-typed, and both fail without part.
   * With several parts there is no such expression: a CONCAT of their STRs is no simpler than this function.
   * @param args The arguments of the call: the datatype, and the parts of the value.
   * @param algebraFactory The factory to create the STR with.
   * @return The STR of the only part of an xsd:string, or undefined for any other call.
   */
  public simplifyCall(args: Algebra.Expression[], algebraFactory: AlgebraFactory): Algebra.Expression | undefined {
    const [ datatype, ...parts ] = args;
    return getConstantDatatype(datatype) === TypeURL.XSD_STRING && parts.length === 1 ?
      algebraFactory.createOperatorExpression('str', parts) :
      undefined;
  }

  /**
   * Describe the literal of a call: its datatype if that is a constant, and its parts as its lexical form, as the
   * function does not parse it. `to-literal(xsd:string, "stop ", ?x)` is an xsd:string of `stop ` and a hole.
   * @param args The arguments of the call: the datatype, and the parts of the value.
   * @param algebraFactory The factory to create the expressions of the holes with.
   * @return The shape of the literal.
   */
  public describeCallShape(args: Algebra.Expression[], algebraFactory: AlgebraFactory): ITermShape {
    const [ datatype, ...parts ] = args;
    return createTermShape(
      { termType: 'Literal', datatype: getConstantDatatype(datatype) },
      describeMappingArguments(parts, algebraFactory),
    );
  }
}

/**
 * Get the datatype that every result of a call has.
 * @param datatype The first argument of the call.
 * @return The datatype IRI if the argument is a constant IRI, or undefined.
 */
function getConstantDatatype(datatype: Algebra.Expression): string | undefined {
  return isKnownSubType(datatype, Algebra.ExpressionTypes.TERM) && datatype.term.termType === 'NamedNode' ?
    datatype.term.value :
    undefined;
}
