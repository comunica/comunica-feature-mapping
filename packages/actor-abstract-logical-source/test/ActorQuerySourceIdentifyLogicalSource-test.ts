import type { MediatorDereference } from '@comunica/bus-dereference';
import { ActorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import type { IQuerySourceUnidentifiedLogicalSource } from '@comunica/utils-mapping';
import { ActorQuerySourceIdentifyLogicalSource } from '../lib/ActorQuerySourceIdentifyLogicalSource';
import type { ILogicalSourceMediators, ILogicalSourceRecords } from '../lib/QuerySourceLogicalSource';
import { QuerySourceLogicalSource } from '../lib/QuerySourceLogicalSource';
import '@comunica/utils-jest';

/**
 * A logical source without records.
 */
class QuerySourceLogicalSourceEmpty extends QuerySourceLogicalSource {
  public readRecords(): Promise<ILogicalSourceRecords> {
    throw new Error('not read');
  }
}

/**
 * An actor of a reference formulation without records.
 */
class ActorQuerySourceIdentifyLogicalSourceEmpty extends ActorQuerySourceIdentifyLogicalSource {
  public readonly referenceFormulation = 'ex:CSV';

  protected createQuerySource(sourceUrl: string): QuerySourceLogicalSource {
    return new QuerySourceLogicalSourceEmpty(sourceUrl, this);
  }
}

describe('ActorQuerySourceIdentifyLogicalSource', () => {
  let actor: ActorQuerySourceIdentifyLogicalSource;
  let context: IActionContext;
  let mediateDereference: jest.Mock;
  let querySourceUnidentified: IQuerySourceUnidentifiedLogicalSource;

  beforeEach(() => {
    mediateDereference = jest.fn();
    actor = new ActorQuerySourceIdentifyLogicalSourceEmpty({
      name: 'actor',
      bus: new Bus({ name: 'bus' }),
      ...<ILogicalSourceMediators> {},
      mediatorDereference: <MediatorDereference> <unknown> { mediate: mediateDereference },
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

  it('should test on logical sources of its reference formulation, and pass them on', async() => {
    const result = await actor.test({ querySourceUnidentified, context });
    expect(result).toPassTestVoid();
    expect(result.getSideData()).toBe(querySourceUnidentified);
  });

  it('should not test on other query sources', async() => {
    const message = 'actor requires a logical source with reference formulation ex:CSV.';
    await expect(actor.test({ querySourceUnidentified: { type: 'sparql', value: 'data.csv' }, context }))
      .resolves.toFailTest(message);
    const otherFormulation: IQuerySourceUnidentifiedLogicalSource = {
      ...querySourceUnidentified,
      referenceFormulation: 'ex:JSON',
    };
    await expect(actor.test({ querySourceUnidentified: otherFormulation, context })).resolves.toFailTest(message);
  });

  it('should identify a logical source with its context, before fetching data', async() => {
    const { querySource } = await actor.run({ querySourceUnidentified, context }, querySourceUnidentified);
    expect(querySource.source).toBeInstanceOf(QuerySourceLogicalSourceEmpty);
    expect(querySource.source.referenceValue).toBe('data.csv');
    expect(querySource.context).toBe(querySourceUnidentified.context);
    expect(mediateDereference).not.toHaveBeenCalled();
  });
});
