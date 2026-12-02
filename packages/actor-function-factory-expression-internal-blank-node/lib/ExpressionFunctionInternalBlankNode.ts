import { ExpressionFunctionBase } from '@comunica/bus-function-factory';
import { KeysInitQuery } from '@comunica/context-entries';
import type { ComunicaDataFactory, IEvalContext, TermExpression } from '@comunica/types';
import { BlankNode } from '@comunica/utils-expression-evaluator';
import { FUNCTION_INTERNAL_BLANK_NODE } from '@comunica/utils-rml';
import type * as RDF from '@rdfjs/types';

/**
 * Replace a character that a blank node label may not contain by its code point.
 * @param character The character.
 * @return The code point in hexadecimal, between underscores.
 */
function encodeLabelCharacter(character: string): string {
  return `_${character.codePointAt(0)!.toString(16)}_`;
}

/**
 * A function that gives the same blank node for the same arguments, unlike BNODE, which scopes it to a solution.
 * It follows the convention of https://github.com/jitsedesmet/sparql-view-unfold:
 * the label encodes each argument with its term type, and every string with its length, so that it needs no escaping.
 * Unlike there, an argument that is unbound or errors makes the call error, so that no blank node is generated,
 * as RML requires for a missing referenced value.
 */
export class ExpressionFunctionInternalBlankNode extends ExpressionFunctionBase {
  public static readonly FUNCTION_NAME = FUNCTION_INTERNAL_BLANK_NODE;

  public constructor() {
    super({
      arity: Number.POSITIVE_INFINITY,
      operator: ExpressionFunctionInternalBlankNode.FUNCTION_NAME,
      apply: async({ args, mapping, exprEval }: IEvalContext): Promise<TermExpression> => {
        const dataFactory: ComunicaDataFactory = exprEval.context.getSafe(KeysInitQuery.dataFactory);
        let encoding = '';
        for (const argument of args) {
          // Terms and variables are read without the asynchronous evaluation of nested expressions
          const term = exprEval.evaluateDirectly?.(argument, mapping) ??
            await exprEval.evaluatorExpressionEvaluation(argument, mapping);
          encoding += ExpressionFunctionInternalBlankNode.encodeTerm(term.toRDF(dataFactory));
        }
        return new BlankNode(ExpressionFunctionInternalBlankNode.getBlankNodeLabel(encoding));
      },
    });
  }

  /**
   * Encode a term as sparql-view-unfold does.
   * @param term The term an argument evaluates to.
   * @return Its term type, followed by its strings as `,<length>:<string>`.
   */
  public static encodeTerm(term: RDF.Term): string {
    const field = (value: string): string => `,${[ ...value ].length}:${value}`;
    switch (term.termType) {
      case 'NamedNode':
        return `,iri${field(term.value)}`;
      case 'Literal':
        return `,literal${field(term.value)}${field(term.datatype.value)}${field(term.language)}${
          field((<{ direction?: string }> term).direction ?? '')}`;
      case 'Quad':
        return `,triple${ExpressionFunctionInternalBlankNode.encodeTerm(term.subject)}${
          ExpressionFunctionInternalBlankNode.encodeTerm(term.predicate)}${
          ExpressionFunctionInternalBlankNode.encodeTerm(term.object)}`;
      default:
        return `,bnode${field(term.value)}`;
    }
  }

  /**
   * Encode a string as a blank node label that every RDF serialization accepts.
   * @param value The string identifying the blank node.
   * @return A label that is unique for the given string.
   */
  public static getBlankNodeLabel(value: string): string {
    return `internal${value.replaceAll(/[^a-z0-9]/giu, encodeLabelCharacter)}`;
  }
}
