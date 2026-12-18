import type { ILogicalSourceMediators } from '@comunica/actor-abstract-logical-source';
import { ActionContext, Bus } from '@comunica/core';
import type { IQuerySourceUnidentifiedLogicalSource } from '@comunica/utils-mapping';
import { RML_REFERENCE_FORMULATION_CSV } from '@comunica/utils-mapping';
import { ActorQuerySourceIdentifyLogicalSourceCsv } from '../lib/ActorQuerySourceIdentifyLogicalSourceCsv';
import { QuerySourceLogicalSourceCsv } from '../lib/QuerySourceLogicalSourceCsv';
import '@comunica/utils-jest';

describe('ActorQuerySourceIdentifyLogicalSourceCsv', () => {
  it('should identify logical sources of CSV data', async() => {
    const actor = new ActorQuerySourceIdentifyLogicalSourceCsv({
      name: 'actor',
      bus: new Bus({ name: 'bus' }),
      ...<ILogicalSourceMediators> {},
      estimatedBytesPerRecord: 10,
    });
    const querySourceUnidentified: IQuerySourceUnidentifiedLogicalSource = {
      type: 'logicalSource',
      value: 'data.csv',
      referenceFormulation: RML_REFERENCE_FORMULATION_CSV,
    };
    const context = new ActionContext();
    await expect(actor.test({ querySourceUnidentified, context })).resolves.toPassTestVoid();
    const { querySource } = await actor.run({ querySourceUnidentified, context }, querySourceUnidentified);
    expect(querySource.source).toBeInstanceOf(QuerySourceLogicalSourceCsv);
    expect(querySource.source).toMatchObject({ referenceValue: 'data.csv', estimatedBytesPerRecord: 10 });
  });
});
