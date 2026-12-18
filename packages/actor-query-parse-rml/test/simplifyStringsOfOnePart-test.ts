import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { FUNCTION_MAPPING_TO_LITERAL } from '@comunica/utils-mapping';
import { XSD_STRING } from '@traqula/algebra-rml-alpha';
import { DataFactory } from 'rdf-data-factory';
import { simplifyStringsOfOnePart } from '../lib/simplifyStringsOfOnePart';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);

describe('simplifyStringsOfOnePart', () => {
  const x = AF.createTermExpression(DF.variable('x'));
  const text = (value: string): Algebra.Expression => AF.createTermExpression(DF.literal(value));
  const str = (expression: Algebra.Expression): Algebra.Expression =>
    AF.createOperatorExpression('str', [ expression ]);

  /**
   * Bind a variable to an expression.
   * @param expression The expression.
   * @return The operation.
   */
  function bind(expression: Algebra.Expression): Algebra.Extend {
    return AF.createExtend(AF.createValues([], []), DF.variable('key'), expression);
  }

  /**
   * Create a call of to-literal.
   * @param datatype The datatype IRI.
   * @param parts The parts of the value.
   * @return The call.
   */
  function literalOf(datatype: string, ...parts: Algebra.Expression[]): Algebra.Expression {
    return AF.createNamedExpression(
      DF.namedNode(FUNCTION_MAPPING_TO_LITERAL),
      [ AF.createTermExpression(DF.namedNode(datatype)), ...parts ],
    );
  }

  it('should replace an xsd:string of one part by the string value of that part, innermost first', () => {
    const upper = AF.createOperatorExpression('ucase', [ literalOf(XSD_STRING, x) ]);
    expect(simplifyStringsOfOnePart(bind(literalOf(XSD_STRING, upper)), AF))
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
      expect(simplifyStringsOfOnePart(bind(expression), AF)).toEqual(bind(expression));
    }
  });
});
