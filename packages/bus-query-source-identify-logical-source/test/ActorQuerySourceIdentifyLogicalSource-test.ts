import type { IActorTest, TestResult } from '@comunica/core';
import { ActionContext, Bus, failTest, passTestVoid } from '@comunica/core';
import type { IQuerySourceUnidentifiedLogicalSource } from '@comunica/utils-mapping';
import type { IActorQuerySourceIdentifyLogicalSourceOutput } from '../lib/ActorQuerySourceIdentifyLogicalSource';
import { ActorQuerySourceIdentifyLogicalSource } from '../lib/ActorQuerySourceIdentifyLogicalSource';
import '@comunica/utils-jest';

/**
 * An actor for documents with the reference formulation ex:CSV.
 */
class ActorQuerySourceIdentifyLogicalSourceCsv extends ActorQuerySourceIdentifyLogicalSource {
  public readonly sourceTypes = [ 'document' ];

  public async testLogicalSource(
    { logicalSource }: { logicalSource: IQuerySourceUnidentifiedLogicalSource },
  ): Promise<TestResult<IActorTest>> {
    return logicalSource.referenceFormulation === 'ex:CSV' ? passTestVoid() : failTest('requires ex:CSV');
  }

  public async run(): Promise<IActorQuerySourceIdentifyLogicalSourceOutput> {
    throw new Error('Not identified in this test');
  }
}

describe('ActorQuerySourceIdentifyLogicalSource', () => {
  const actor = new ActorQuerySourceIdentifyLogicalSourceCsv({ name: 'actor', bus: new Bus({ name: 'bus' }) });
  const context = new ActionContext();
  const logicalSource: IQuerySourceUnidentifiedLogicalSource =
    { type: 'logicalSource', sourceType: 'document', value: 'data.csv', referenceFormulation: 'ex:CSV' };

  it('should test the logical sources of its source types further', async() => {
    await expect(actor.test({ logicalSource, context })).resolves.toPassTestVoid();
    await expect(actor.test({ logicalSource: { ...logicalSource, referenceFormulation: 'ex:JSON' }, context }))
      .resolves.toFailTest('requires ex:CSV');
  });

  it('should fail on the logical sources of other source types', async() => {
    await expect(actor.test({ logicalSource: { ...logicalSource, sourceType: 'database' }, context }))
      .resolves.toFailTest('actor only supports the source types document, not database');
  });
});
