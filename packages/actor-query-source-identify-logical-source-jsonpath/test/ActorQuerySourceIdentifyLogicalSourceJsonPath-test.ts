import type { ILogicalSourceMediators } from '@comunica/actor-abstract-logical-source';
import { ActionContext, Bus } from '@comunica/core';
import type { IQuerySourceUnidentifiedLogicalSource } from '@comunica/utils-mapping';
import { RML_REFERENCE_FORMULATION_JSONPATH } from '@comunica/utils-mapping';
import { ActorQuerySourceIdentifyLogicalSourceJsonPath } from '../lib/ActorQuerySourceIdentifyLogicalSourceJsonPath';
import { QuerySourceLogicalSourceJsonPath } from '../lib/QuerySourceLogicalSourceJsonPath';
import '@comunica/utils-jest';

describe('ActorQuerySourceIdentifyLogicalSourceJsonPath', () => {
  it('should identify logical sources of JSON data', async() => {
    const actor = new ActorQuerySourceIdentifyLogicalSourceJsonPath({
      name: 'actor',
      bus: new Bus({ name: 'bus' }),
      ...<ILogicalSourceMediators> {},
    });
    const querySourceUnidentified: IQuerySourceUnidentifiedLogicalSource = {
      type: 'logicalSource',
      value: 'data.json',
      referenceFormulation: RML_REFERENCE_FORMULATION_JSONPATH,
    };
    const context = new ActionContext();
    await expect(actor.test({ querySourceUnidentified, context })).resolves.toPassTestVoid();
    const { querySource } = await actor.run({ querySourceUnidentified, context }, querySourceUnidentified);
    expect(querySource.source).toBeInstanceOf(QuerySourceLogicalSourceJsonPath);
    expect(querySource.source).toMatchObject({ referenceValue: 'data.json' });
  });
});
