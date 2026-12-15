import type { MediatorDereference } from '@comunica/bus-dereference';
import { ActorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import type {
  IActionResolveMappingSource,
  IActorResolveMappingSourceOutput,
  IMappingSourceResolver,
  MediatorResolveMappingSource,
} from '@comunica/bus-resolve-mapping-source';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import { getMockMediatorMergeBindingsContext } from '@comunica/utils-jest';
import type { IQuerySourceUnidentifiedLogicalSource } from '@comunica/utils-mapping';
import { ActorQuerySourceIdentifyLogicalSource } from '../lib/ActorQuerySourceIdentifyLogicalSource';
import { QuerySourceLogicalSource } from '../lib/QuerySourceLogicalSource';

describe('ActorQuerySourceIdentifyLogicalSource', () => {
  let actor: ActorQuerySourceIdentifyLogicalSource;
  let context: IActionContext;
  let mappingSourceResolver: IMappingSourceResolver;
  let mediateDereference: jest.Mock;
  let mediateResolveMappingSource: jest.Mock<
    Promise<IActorResolveMappingSourceOutput>,
    [IActionResolveMappingSource]
  >;
  let querySourceUnidentified: IQuerySourceUnidentifiedLogicalSource;

  beforeEach(() => {
    mappingSourceResolver = { describeReference: jest.fn(), resolveRecords: jest.fn() };
    mediateDereference = jest.fn();
    mediateResolveMappingSource = jest
      .fn<Promise<IActorResolveMappingSourceOutput>, [IActionResolveMappingSource]>()
      .mockResolvedValue({ mappingSourceResolver });
    const mediatorDereference: Pick<MediatorDereference, 'mediate'> = { mediate: mediateDereference };
    const mediatorResolveMappingSource: Pick<MediatorResolveMappingSource, 'mediate'> =
      { mediate: mediateResolveMappingSource };
    actor = new ActorQuerySourceIdentifyLogicalSource({
      name: 'actor',
      bus: new Bus({ name: 'bus' }),
      mediatorDereference: <MediatorDereference> mediatorDereference,
      mediatorResolveMappingSource: <MediatorResolveMappingSource> mediatorResolveMappingSource,
      mediatorMergeBindingsContext: getMockMediatorMergeBindingsContext(),
    });
    context = new ActionContext();
    querySourceUnidentified = {
      type: 'logicalSource',
      value: 'data.csv',
      referenceFormulation: 'ex:CSV',
      context: new ActionContext({ key: 'value' }),
    };
  });

  it('should be an ActorQuerySourceIdentify', () => {
    expect(actor).toBeInstanceOf(ActorQuerySourceIdentify);
  });

  it('should test on logical sources, and pass them on', async() => {
    const result = await actor.test({ querySourceUnidentified, context });
    expect(result).toPassTestVoid();
    expect(result.getSideData()).toBe(querySourceUnidentified);
  });

  it('should not test on other query sources', async() => {
    const message = 'actor requires a query source of type logicalSource.';
    await expect(actor.test({ querySourceUnidentified: { type: 'sparql', value: 'data.csv' }, context }))
      .resolves.toFailTest(message);
    // A logical source names its reference formulation
    await expect(actor.test({ querySourceUnidentified: { type: 'logicalSource', value: 'data.csv' }, context }))
      .resolves.toFailTest(message);
  });

  it('should identify a logical source with the resolver of its reference formulation, without data', async() => {
    const { querySource } = await actor.run({ querySourceUnidentified, context }, querySourceUnidentified);
    expect(querySource.source).toBeInstanceOf(QuerySourceLogicalSource);
    expect(querySource.source).toMatchObject({
      referenceValue: 'data.csv',
      referenceFormulation: 'ex:CSV',
      mappingSourceResolver,
    });
    expect(querySource.context).toBe(querySourceUnidentified.context);
    expect(mediateResolveMappingSource).toHaveBeenCalledWith({ referenceFormulation: 'ex:CSV', context });
    expect(mediateDereference).not.toHaveBeenCalled();
  });

  it('should reject an unsupported reference formulation', async() => {
    mediateResolveMappingSource.mockRejectedValue(new Error('unsupported reference formulation'));
    await expect(actor.run({ querySourceUnidentified, context }, querySourceUnidentified))
      .rejects.toThrow('unsupported reference formulation');
  });
});
