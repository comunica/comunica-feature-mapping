import { ActorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import { ActionContext, Bus, failTest, passTest } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import type { IQuerySourceUnidentifiedLogicalSource } from '@comunica/utils-mapping';
import { ActorQuerySourceIdentifyLogicalSource } from '../lib/ActorQuerySourceIdentifyLogicalSource';
import { QuerySourceLogicalSource } from '../lib/QuerySourceLogicalSource';
import '@comunica/utils-jest';

describe('ActorQuerySourceIdentifyLogicalSource', () => {
  let actor: ActorQuerySourceIdentifyLogicalSource;
  let context: IActionContext;
  let mediatorDereference: any;
  let mediatorResolveMappingSource: any;
  let querySourceUnidentified: IQuerySourceUnidentifiedLogicalSource;

  beforeEach(() => {
    mediatorDereference = { mediate: jest.fn() };
    mediatorResolveMappingSource = { mediateActor: jest.fn(async() => passTest('reference formulation actor')) };
    actor = new ActorQuerySourceIdentifyLogicalSource({
      name: 'actor',
      bus: new Bus({ name: 'bus' }),
      mediatorDereference,
      mediatorResolveMappingSource,
      mediatorMergeBindingsContext: <any> {},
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

  it('should test on logical sources', async() => {
    await expect(actor.test({ querySourceUnidentified, context })).resolves.toPassTestVoid();
  });

  it('should not test on other query sources', async() => {
    await expect(actor.test({ querySourceUnidentified: { type: 'sparql', value: 'data.csv' }, context }))
      .resolves.toFailTest('actor requires a query source of type logicalSource.');
  });

  it('should identify a logical source with the actor of its reference formulation, before fetching data', async() => {
    const { querySource } = await actor.run({ querySourceUnidentified, context });
    expect(querySource.source).toBeInstanceOf(QuerySourceLogicalSource);
    expect(querySource.source).toMatchObject({
      referenceValue: 'data.csv',
      referenceFormulation: 'ex:CSV',
      referenceFormulationActor: 'reference formulation actor',
    });
    expect(querySource.context).toBe(querySourceUnidentified.context);
    expect(mediatorResolveMappingSource.mediateActor).toHaveBeenCalledWith(expect.objectContaining({
      referenceFormulation: 'ex:CSV',
      references: [],
      context,
    }));
    expect(mediatorDereference.mediate).not.toHaveBeenCalled();
  });

  it('should reject an unsupported reference formulation', async() => {
    mediatorResolveMappingSource.mediateActor.mockResolvedValue(failTest('unsupported reference formulation'));
    await expect(actor.run({ querySourceUnidentified, context })).rejects.toThrow('unsupported reference formulation');
  });
});
