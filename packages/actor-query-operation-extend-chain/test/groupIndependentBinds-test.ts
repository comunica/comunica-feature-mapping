import { DataFactory } from 'rdf-data-factory';
import { groupIndependentBinds } from '../lib/groupIndependentBinds';

const DF = new DataFactory();

/**
 * The variables of the groups of binds.
 * @param binds The variable of every bind and the variables it reads, in evaluation order.
 * @return The variables of every group.
 */
function groupVariables(binds: [string, string[]][]): string[][] {
  const chainBinds = binds.map(([ variable, reads ]) => ({ variable: DF.variable(variable), reads: new Set(reads) }));
  return groupIndependentBinds(chainBinds).map(group => group.map(bind => bind.variable.value));
}

describe('groupIndependentBinds', () => {
  it('should give no groups for no binds', () => {
    expect(groupVariables([])).toEqual([]);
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
