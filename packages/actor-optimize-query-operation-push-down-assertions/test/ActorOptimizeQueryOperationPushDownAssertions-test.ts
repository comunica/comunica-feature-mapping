import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { createFilterFalse, createTransformationContext } from '@comunica/utils-mapping';
import { assignOperationSource, getOperationSource } from '@comunica/utils-query-operation';
import type { Algebra } from '@traqula/algebra-transformations-1-2';
import { DataFactory } from 'rdf-data-factory';
import { mappingSourceOf } from '../../actor-optimize-query-operation-apply-reference-facts/test/expressionBuilders';
import { ActorOptimizeQueryOperationPushDownAssertions } from '../lib/ActorOptimizeQueryOperationPushDownAssertions';
import '@comunica/utils-jest';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);

describe('ActorOptimizeQueryOperationPushDownAssertions', () => {
  const source = { source: <any> { referenceValue: 'source' }};
  const s = DF.variable('s');
  const a = DF.namedNode('ex:a');
  let actor: ActorOptimizeQueryOperationPushDownAssertions;
  let context: IActionContext;

  beforeEach(() => {
    actor = new ActorOptimizeQueryOperationPushDownAssertions({ name: 'actor', bus: new Bus({ name: 'bus' }) });
    context = new ActionContext({ [KeysInitQuery.dataFactory.name]: DF });
  });

  /**
   * Run the actor on an operation filtered on `sameTerm(?s, ex:a)`.
   * @param operation The operation to filter.
   * @return The operation the assertion is written into, below the bind of `?s` that the rewrite adds.
   */
  async function pushInto(operation: Algebra.Operation): Promise<Algebra.Operation> {
    const filter = AF.createFilter(operation, AF.createOperatorExpression('sameterm', [
      AF.createTermExpression(s),
      AF.createTermExpression(a),
    ]));
    const { operation: result } = await actor.run({ operation: filter, context });
    return (<Algebra.Extend> result).input;
  }

  it('should be an ActorOptimizeQueryOperation', () => {
    expect(actor).toBeInstanceOf(ActorOptimizeQueryOperation);
  });

  it('should always test', async() => {
    await expect(actor.test({ operation: AF.createNop(), context })).resolves.toPassTestVoid();
  });

  it('should empty the union branches of a join without filters that never join', async() => {
    const branch = (term: string): Algebra.Operation =>
      AF.createExtend(AF.createBgp([]), s, AF.createTermExpression(DF.namedNode(term)));
    const union = AF.createUnion([ branch('ex://stops/1'), branch('ex://shapes/1') ]);
    const operation = AF.createJoin([ union, branch('ex://stops/1') ]);

    const pruned = createFilterFalse(createTransformationContext(AF), branch('ex://shapes/1'));
    await expect(actor.run({ operation, context })).resolves.toEqual({
      operation: AF.createJoin([ AF.createUnion([ branch('ex://stops/1'), pruned ]), branch('ex://stops/1') ]),
      context,
    });
  });

  it('should filter a SOURCE on the constant that another operand binds a key to', async() => {
    const [ id, key ] = [ 'id', 'key' ].map(name => DF.variable(name));
    const mappingSource = mappingSourceOf('ex:csv', [{ variable: id, reference: 'id' }], {});
    const literal = AF.createTermExpression(DF.literal('1'));
    const constant = AF.createExtend(AF.createBgp([]), key, literal);
    const operation = AF.createJoin([ AF.createExtend(mappingSource, key, AF.createTermExpression(id)), constant ]);
    const filtered = AF.createFilter(mappingSource, AF.createOperatorExpression('sameterm', [
      AF.createTermExpression(id),
      literal,
    ]));
    await expect(actor.run({ operation, context })).resolves.toEqual({
      operation: AF.createJoin([ AF.createExtend(filtered, key, literal), constant ]),
      context,
    });
  });

  it('should return an operation without filters and joins as it is', async() => {
    const operation = AF.createProject(AF.createPattern(s, DF.namedNode('ex:p'), DF.variable('o')), []);
    await expect(actor.run({ operation, context })).resolves.toEqual({ operation, context });
  });

  it('should keep the source of a pattern it writes a term into', async() => {
    const pattern = assignOperationSource(AF.createPattern(s, DF.namedNode('ex:p'), DF.variable('o')), source);
    const [ result ] = (<Algebra.Bgp> await pushInto(AF.createBgp([ pattern ]))).patterns;
    expect(result.subject).toEqual(a);
    expect(getOperationSource(result)).toBe(source);
  });

  it('should keep the source of a path it writes a term into', async() => {
    const path = assignOperationSource(AF.createPath(s, AF.createLink(DF.namedNode('ex:p')), DF.variable('o')), source);
    const result = <Algebra.Path> await pushInto(path);
    expect(result.subject).toEqual(a);
    expect(getOperationSource(result)).toBe(source);
  });
});
