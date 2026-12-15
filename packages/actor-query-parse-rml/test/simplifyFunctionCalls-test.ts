import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { DataFactory } from 'rdf-data-factory';
import type { FunctionCallSimplifier } from '../lib/simplifyFunctionCalls';
import { simplifyFunctionCalls } from '../lib/simplifyFunctionCalls';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);

describe('simplifyFunctionCalls', () => {
  const x = AF.createTermExpression(DF.variable('x'));

  /**
   * Bind a variable to an expression.
   * @param expression The expression.
   * @return The operation.
   */
  function bind(expression: Algebra.Expression): Algebra.Extend {
    return AF.createExtend(AF.createValues([], []), DF.variable('key'), expression);
  }

  /**
   * Create a call of a named function.
   * @param name The name of the function.
   * @param args The arguments.
   * @return The call.
   */
  function call(name: string, args: Algebra.Expression[]): Algebra.Expression {
    return AF.createNamedExpression(DF.namedNode(name), args);
  }

  /**
   * Simplify a call of ex:identity into its argument, and declare nothing for any other function.
   */
  const simplifyFunctionCall: FunctionCallSimplifier = (functionName, args) =>
    functionName === 'ex:identity' ? args[0] : undefined;

  it('should replace a call by the simpler expression that its function declares, innermost first', () => {
    expect(simplifyFunctionCalls(bind(call('ex:identity', [ call('ex:identity', [ x ]) ])), simplifyFunctionCall))
      .toEqual(bind(x));
  });

  it('should keep a call of a function that declares no simpler expression', () => {
    expect(simplifyFunctionCalls(bind(call('ex:other', [ call('ex:identity', [ x ]) ])), simplifyFunctionCall))
      .toEqual(bind(call('ex:other', [ x ])));
  });
});
