import { createTransformationContext, peelExtends } from '@comunica/utils-mapping';
import type { Algebra } from '@traqula/algebra-transformations-1-2';
import { AlgebraFactory } from '@traqula/algebra-transformations-1-2';
import { DataFactory } from 'rdf-data-factory';
import { groupIndependentBinds } from '../lib';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);

/**
 * The variables of the groups of an EXTEND chain over a BGP.
 * @param binds The variable and the variables read by the expression of every bind, in evaluation order.
 * @return The variable names of every group.
 */
function groupVariables(binds: [string, string[]][]): string[][] {
  const chain = binds.reduce<Algebra.Operation>((input, [ variable, reads ]) => AF.createExtend(
    input,
    DF.variable(variable),
    AF.createOperatorExpression('concat', reads.map(read => AF.createTermExpression(DF.variable(read)))),
  ), AF.createBgp([]));
  return groupIndependentBinds(peelExtends(createTransformationContext(AF), chain).binds)
    .map(group => group.map(bind => bind.variable.value));
}

describe('groupIndependentBinds', () => {
  it('should give no groups for no binds', () => {
    expect(groupIndependentBinds([])).toEqual([]);
  });

  it('should group independent binds together', () => {
    expect(groupVariables([[ 'a', [ 's' ]], [ 'b', [ 's' ]], [ 'c', []]])).toEqual([[ 'a', 'b', 'c' ]]);
  });

  it('should evaluate every bind one group after the last bind it reads', () => {
    expect(groupVariables([
      [ 'a', []],
      [ 'b', []],
      [ 'c', [ 'a' ]],
      [ 'd', [ 'b' ]],
      [ 'e', [ 'c' ]],
    ])).toEqual([[ 'a', 'b' ], [ 'c', 'd' ], [ 'e' ]]);
  });

  it('should not evaluate a bind before a bind that reads its variable unbound', () => {
    expect(groupVariables([[ 'a', []], [ 'b', [ 'a', 'd' ]], [ 'd', []]])).toEqual([[ 'a' ], [ 'b', 'd' ]]);
  });
});
