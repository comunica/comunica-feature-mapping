import type { Algebra } from '@comunica/utils-algebra';
import { XSD_STRING } from '@traqula/algebra-rml-alpha';
import {
  simplifyStringLiteralGeneratorsOfOneVaryingPart,
} from '../lib/simplifyStringLiteralGeneratorsOfOneVaryingPart';
import { AF, DF, literalOf, str, termOf, text } from './expressionBuilders';

describe('simplifyStringLiteralGeneratorsOfOneVaryingPart', () => {
  const x = termOf(DF.variable('x'));

  /**
   * Bind a variable to an expression.
   * @param expression The expression.
   * @return The operation.
   */
  function bind(expression: Algebra.Expression): Algebra.Extend {
    return AF.createExtend(AF.createValues([], []), DF.variable('key'), expression);
  }

  it('should replace a to-literal of xsd:string of one varying part by the STR of that part, innermost first', () => {
    const upper = AF.createOperatorExpression('ucase', [ literalOf(XSD_STRING, x) ]);
    expect(simplifyStringLiteralGeneratorsOfOneVaryingPart(bind(literalOf(XSD_STRING, upper)), AF))
      .toEqual(bind(str(AF.createOperatorExpression('ucase', [ str(x) ]))));
  });

  it('should keep an xsd:string of several parts or fixed text only, another datatype, and other calls', () => {
    const kept = [
      literalOf(XSD_STRING, text('stop '), x),
      literalOf(XSD_STRING, text('stop')),
      literalOf(`${XSD_STRING.slice(0, -'string'.length)}integer`, x),
      AF.createNamedExpression(DF.namedNode('ex:other'), [ x ]),
    ];
    for (const expression of kept) {
      expect(simplifyStringLiteralGeneratorsOfOneVaryingPart(bind(expression), AF)).toEqual(bind(expression));
    }
  });
});
