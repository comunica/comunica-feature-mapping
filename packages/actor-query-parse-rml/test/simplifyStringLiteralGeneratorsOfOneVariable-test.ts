import type { Algebra } from '@comunica/utils-algebra';
import { XSD_STRING } from '@traqula/algebra-rml-alpha';
import { simplifyStringLiteralGeneratorsOfOneVariable } from '../lib/simplifyStringLiteralGeneratorsOfOneVariable';
import { AF, DF, literalOf, str, termOf, text } from './expressionBuilders';

describe('simplifyStringLiteralGeneratorsOfOneVariable', () => {
  const x = termOf(DF.variable('x'));

  /**
   * Bind a variable to an expression.
   * @param expression The expression.
   * @return The operation.
   */
  function bind(expression: Algebra.Expression): Algebra.Extend {
    return AF.createExtend(AF.createValues([], []), DF.variable('key'), expression);
  }

  it('should replace a to-literal of xsd:string of one variable by the STR of that variable, in any expression', () => {
    const upper = AF.createOperatorExpression('ucase', [ literalOf(XSD_STRING, x) ]);
    expect(simplifyStringLiteralGeneratorsOfOneVariable(bind(upper), AF))
      .toEqual(bind(AF.createOperatorExpression('ucase', [ str(x) ])));
  });

  it('should keep an xsd:string of several parts or fixed text only, another datatype, and other calls', () => {
    const kept = [
      literalOf(XSD_STRING, text('stop '), x),
      literalOf(XSD_STRING, text('stop')),
      literalOf(`${XSD_STRING.slice(0, -'string'.length)}integer`, x),
      AF.createNamedExpression(DF.namedNode('ex:other'), [ x ]),
    ];
    for (const expression of kept) {
      expect(simplifyStringLiteralGeneratorsOfOneVariable(bind(expression), AF)).toEqual(bind(expression));
    }
  });
});
