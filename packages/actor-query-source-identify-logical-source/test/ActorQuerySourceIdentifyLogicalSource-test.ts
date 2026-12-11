import type { MediatorDereference } from '@comunica/bus-dereference';
import { ActorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import type {
  IActionResolveMappingSource,
  IActorResolveMappingSourceOutput,
  MappingReferencedValues,
  MediatorResolveMappingSource,
} from '@comunica/bus-resolve-mapping-source';
import { ActorResolveMappingSource } from '@comunica/bus-resolve-mapping-source';
import type { TestResult } from '@comunica/core';
import { ActionContext, Bus, failTest, passTest } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import { getMockMediatorMergeBindingsContext } from '@comunica/utils-jest';
import type { IQuerySourceUnidentifiedLogicalSource } from '@comunica/utils-mapping';
import { RmlAlgebra } from '@comunica/utils-mapping';
import { ArrayIterator } from 'asynciterator';
import { ActorQuerySourceIdentifyLogicalSource } from '../lib/ActorQuerySourceIdentifyLogicalSource';
import { QuerySourceLogicalSource } from '../lib/QuerySourceLogicalSource';

/**
 * A reference formulation without records.
 */
class ActorResolveMappingSourceEmpty extends ActorResolveMappingSource {
  public readonly referenceFormulations = [ 'ex:CSV' ];

  public async run(): Promise<IActorResolveMappingSourceOutput> {
    return { referencedValues: new ArrayIterator<MappingReferencedValues>([], { autoStart: false }) };
  }
}

describe('ActorQuerySourceIdentifyLogicalSource', () => {
  let actor: ActorQuerySourceIdentifyLogicalSource;
  let context: IActionContext;
  let referenceFormulationActor: ActorResolveMappingSourceEmpty;
  let mediateDereference: jest.Mock;
  let mediateActor: jest.Mock<
    Promise<TestResult<ActorResolveMappingSource, undefined>>,
    [IActionResolveMappingSource]
  >;
  let querySourceUnidentified: IQuerySourceUnidentifiedLogicalSource;

  beforeEach(() => {
    referenceFormulationActor = new ActorResolveMappingSourceEmpty({ name: 'csv', bus: new Bus({ name: 'bus' }) });
    mediateDereference = jest.fn();
    mediateActor = jest.fn<Promise<TestResult<ActorResolveMappingSource, undefined>>, [IActionResolveMappingSource]>(
      async() => passTest(referenceFormulationActor),
    );
    const mediatorDereference: Pick<MediatorDereference, 'mediate'> = { mediate: mediateDereference };
    const mediatorResolveMappingSource: Pick<MediatorResolveMappingSource, 'mediateActor'> = { mediateActor };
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
      sourceType: RmlAlgebra.SourceTypes.DOCUMENT,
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
    // A logical source names a known source type and its reference formulation
    const { referenceFormulation, ...withoutReferenceFormulation } = querySourceUnidentified;
    for (const invalid of [
      { ...querySourceUnidentified, sourceType: 'database' },
      { type: 'logicalSource', value: 'data.csv', referenceFormulation },
      withoutReferenceFormulation,
    ]) {
      await expect(actor.test({ querySourceUnidentified: invalid, context })).resolves.toFailTest(message);
    }
  });

  it('should identify a logical source with the actor of its reference formulation, before fetching data', async() => {
    const { querySource } = await actor.run({ querySourceUnidentified, context }, querySourceUnidentified);
    expect(querySource.source).toBeInstanceOf(QuerySourceLogicalSource);
    expect(querySource.source).toMatchObject({
      referenceValue: 'data.csv',
      sourceType: RmlAlgebra.SourceTypes.DOCUMENT,
      referenceFormulation: 'ex:CSV',
      referenceFormulationActor,
    });
    expect(querySource.context).toBe(querySourceUnidentified.context);
    expect(mediateActor).toHaveBeenCalledWith(expect.objectContaining({
      referenceFormulation: 'ex:CSV',
      sourceType: RmlAlgebra.SourceTypes.DOCUMENT,
      sourceUrl: 'data.csv',
      references: [],
      context,
    }));
    // Testing an actor fetches no data
    await expect(mediateActor.mock.calls[0][0].fetchData()).rejects
      .toThrow('The data of a logical source is not fetched to test an actor');
    expect(mediateDereference).not.toHaveBeenCalled();
  });

  it('should reject an unsupported reference formulation', async() => {
    mediateActor.mockResolvedValue(failTest('unsupported reference formulation'));
    await expect(actor.run({ querySourceUnidentified, context }, querySourceUnidentified))
      .rejects.toThrow('unsupported reference formulation');
  });
});
