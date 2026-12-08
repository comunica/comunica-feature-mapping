import { TermFunctionBase } from '@comunica/bus-function-factory';
import { KeysInitQuery } from '@comunica/context-entries';
import type { IInternalEvaluator, TermExpression } from '@comunica/types';
import { BlankNode, declare } from '@comunica/utils-expression-evaluator';
import { FUNCTION_INTERNAL_BLANK_NODE } from '@comunica/utils-mapping';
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
 * It takes any number of arguments, like the function of https://github.com/jitsedesmet/sparql-view-unfold,
 * but an argument without value gives no blank node, and literals with the same lexical form are the same argument.
 */
export class TermFunctionInternalBlankNode extends TermFunctionBase {
  public static readonly FUNCTION_NAME = FUNCTION_INTERNAL_BLANK_NODE;

  public constructor() {
    super({
      arity: Number.POSITIVE_INFINITY,
      operator: TermFunctionInternalBlankNode.FUNCTION_NAME,
      // Arguments of any type are accepted, so there are no overloads to choose from
      overloads: declare(TermFunctionInternalBlankNode.FUNCTION_NAME).collect(),
    });
  }

  public override applyOnTerms(args: TermExpression[], exprEval: IInternalEvaluator): TermExpression {
    const dataFactory = exprEval.context.getSafe(KeysInitQuery.dataFactory);
    return new BlankNode(TermFunctionInternalBlankNode.getBlankNodeLabel(args.map(term => term.toRDF(dataFactory))));
  }

  /**
   * Encode the terms that identify a blank node as a label that every RDF serialization accepts.
   * @param terms The terms, of which IRIs, blank nodes and literals with the same value are told apart.
   * @return A label that is unique for the given terms: each one is written as the first letter of its term type,
   * the length of its value and that value, which can be read back, and every character that is not a letter or
   * digit is then replaced by its code point.
   */
  public static getBlankNodeLabel(terms: RDF.Term[]): string {
    return `internal${terms
      .map(({ termType, value }) => `${termType[0]}${value.length}:${value}`)
      .join('')
      .replaceAll(/[^a-z0-9]/giu, encodeLabelCharacter)}`;
  }
}
