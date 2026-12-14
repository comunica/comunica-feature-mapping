import { ActorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import type {
  IActionQuerySourceIdentifyLogicalSource,
  IActorQuerySourceIdentifyLogicalSourceOutput,
  MediatorQuerySourceIdentifyLogicalSource,
} from '@comunica/bus-query-source-identify-logical-source';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext, IQuerySource } from '@comunica/types';
import type { IQuerySourceUnidentifiedLogicalSource } from '@comunica/utils-mapping';
import { RmlAlgebra } from '@comunica/utils-mapping';
import { ActorQuerySourceIdentifyLogicalSource } from '../lib/ActorQuerySourceIdentifyLogicalSource';
import '@comunica/utils-jest';

describe('ActorQuerySourceIdentifyLogicalSource', () => {
  const source = <IQuerySource> <unknown> { referenceValue: 'data.csv' };
  let actor: ActorQuerySourceIdentifyLogicalSource;
  let context: IActionContext;
  let mediate: jest.Mock<
    Promise<IActorQuerySourceIdentifyLogicalSourceOutput>,
    [IActionQuerySourceIdentifyLogicalSource]
  >;
  let querySourceUnidentified: IQuerySourceUnidentifiedLogicalSource;

  beforeEach(() => {
    mediate = jest.fn<Promise<IActorQuerySourceIdentifyLogicalSourceOutput>, [IActionQuerySourceIdentifyLogicalSource]>(
      async() => ({ source }),
    );
    const mediatorQuerySourceIdentifyLogicalSource: Pick<MediatorQuerySourceIdentifyLogicalSource, 'mediate'> =
      { mediate };
    actor = new ActorQuerySourceIdentifyLogicalSource({
      name: 'actor',
      bus: new Bus({ name: 'bus' }),
      mediatorQuerySourceIdentifyLogicalSource:
        <MediatorQuerySourceIdentifyLogicalSource> mediatorQuerySourceIdentifyLogicalSource,
    });
    context = new ActionContext();
    querySourceUnidentified = {
      type: 'logicalSource',
      sourceType: RmlAlgebra.SourceTypes.DOCUMENT,
      value: 'data.csv',
      referenceFormulation: 'ex:CSV',
      context: new ActionContext({ key: 'value' }),
    };
  });

  it('should be an ActorQuerySourceIdentify', () => {
    expect(actor).toBeInstanceOf(ActorQuerySourceIdentify);
  });

  it('should test on logical sources of any source type, and pass them on', async() => {
    const logicalSource: IQuerySourceUnidentifiedLogicalSource = { ...querySourceUnidentified, sourceType: 'database' };
    const result = await actor.test({ querySourceUnidentified: logicalSource, context });
    expect(result).toPassTestVoid();
    expect(result.getSideData()).toBe(logicalSource);
  });

  it('should not test on other query sources', async() => {
    const message = 'actor requires a query source of type logicalSource.';
    await expect(actor.test({ querySourceUnidentified: { type: 'sparql', value: 'data.csv' }, context }))
      .resolves.toFailTest(message);
    // A logical source names its reference formulation
    await expect(actor.test({ querySourceUnidentified: { type: 'logicalSource', value: 'data.csv' }, context }))
      .resolves.toFailTest(message);
  });

  it('should identify a logical source with the actor of its source type and reference formulation', async() => {
    const { querySource } = await actor.run({ querySourceUnidentified, context }, querySourceUnidentified);
    expect(querySource).toEqual({ source, context: querySourceUnidentified.context });
    expect(mediate).toHaveBeenCalledWith({ logicalSource: querySourceUnidentified, context });
  });
});
