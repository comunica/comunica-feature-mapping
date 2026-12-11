import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { MappingAlgebraFactory, RmlAlgebra } from '@comunica/utils-mapping';
import { assignOperationSource, getOperationSource } from '@comunica/utils-query-operation';
import type { Algebra } from '@traqula/algebra-transformations-1-2';
import { DataFactory } from 'rdf-data-factory';
import { ActorOptimizeQueryOperationPullUpExtends } from '../lib/ActorOptimizeQueryOperationPullUpExtends';
import '@comunica/utils-jest';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
const MAF = new MappingAlgebraFactory(DF);

describe('ActorOptimizeQueryOperationPullUpExtends', () => {
  let actor: ActorOptimizeQueryOperationPullUpExtends;
  let context: IActionContext;

  beforeEach(() => {
    actor = new ActorOptimizeQueryOperationPullUpExtends({ name: 'actor', bus: new Bus({ name: 'bus' }) });
    context = new ActionContext({ [KeysInitQuery.dataFactory.name]: DF });
  });

  it('should be an ActorOptimizeQueryOperation', () => {
    expect(actor).toBeInstanceOf(ActorOptimizeQueryOperation);
  });

  it('should always test', async() => {
    await expect(actor.test({ operation: AF.createNop(), context })).resolves.toPassTestVoid();
  });

  it('should return an operation without extends and orderings as it is', async() => {
    const operation = AF.createProject(AF.createPattern(DF.variable('s'), DF.namedNode('ex:p'), DF.variable('o')), []);
    await expect(actor.run({ operation, context })).resolves.toEqual({ operation, context });
  });

  it('should keep the source of an operation it rewrites', async() => {
    const source = { source: <any> { referenceValue: 'source' }};
    const pattern = AF.createPattern(DF.variable('s'), DF.namedNode('ex:p'), DF.variable('o'));
    const operation = assignOperationSource(AF.createProject(
      AF.createExtend(pattern, DF.variable('x'), AF.createTermExpression(DF.namedNode('ex:a'))),
      [ DF.variable('s') ],
    ), source);

    const { operation: result } = await actor.run({ operation, context });

    expect((<Algebra.Project> result).input).toEqual(pattern);
    expect(getOperationSource(result)).toBe(source);
  });

  it('should drop a bind that a projection discards, keeping the source of a pattern', async() => {
    const source = { source: <any> { referenceValue: 'source' }};
    const pattern = assignOperationSource(
      AF.createPattern(DF.variable('s'), DF.namedNode('ex:p'), DF.variable('o')),
      source,
    );
    const operation = AF.createProject(
      AF.createExtend(pattern, DF.variable('x'), AF.createTermExpression(DF.namedNode('ex:a'))),
      [ DF.variable('s') ],
    );

    const { operation: result } = await actor.run({ operation, context });

    expect(result).toEqual(AF.createProject(pattern, [ DF.variable('s') ]));
    expect(getOperationSource((<Algebra.Project> result).input)).toBe(source);
  });

  it('should float a bind out of a join with a SOURCE operation, which binds its references', async() => {
    const logicalSource = {
      sourceType: RmlAlgebra.SourceTypes.DOCUMENT,
      sourceUrl: 'people.csv',
      referenceFormulation: 'ex:csv',
    };
    const mappingSource = MAF.createMappingSource(logicalSource, [{ variable: DF.variable('x'), reference: 'x' }]);
    const constant = AF.createTermExpression(DF.namedNode('ex:a'));
    const pattern = AF.createPattern(DF.variable('s'), DF.namedNode('ex:p'), DF.variable('o'));
    const bindX = AF.createJoin([ AF.createExtend(pattern, DF.variable('x'), constant), mappingSource ]);
    const bindY = AF.createJoin([ AF.createExtend(pattern, DF.variable('y'), constant), mappingSource ]);

    // The SOURCE operation binds ?x, so a bind of ?x may not rise above it, but one of ?y may.
    await expect(actor.run({ operation: bindX, context })).resolves.toEqual({ operation: bindX, context });
    await expect(actor.run({ operation: bindY, context })).resolves.toEqual({
      operation: AF.createExtend(AF.createJoin([ pattern, mappingSource ]), DF.variable('y'), constant),
      context,
    });
  });
});
