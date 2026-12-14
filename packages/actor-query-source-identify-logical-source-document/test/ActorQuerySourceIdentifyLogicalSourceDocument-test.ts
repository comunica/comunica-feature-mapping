import type { MediatorDereference } from '@comunica/bus-dereference';
import { ActorQuerySourceIdentifyLogicalSource } from '@comunica/bus-query-source-identify-logical-source';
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
import { ActorQuerySourceIdentifyLogicalSourceDocument } from '../lib/ActorQuerySourceIdentifyLogicalSourceDocument';
import { QuerySourceLogicalSourceDocument } from '../lib/QuerySourceLogicalSourceDocument';

/**
 * A reference formulation without records.
 */
class ActorResolveMappingSourceEmpty extends ActorResolveMappingSource {
  public readonly referenceFormulation = 'ex:CSV';

  public async run(): Promise<IActorResolveMappingSourceOutput> {
    return { referencedValues: new ArrayIterator<MappingReferencedValues>([], { autoStart: false }) };
  }
}

describe('ActorQuerySourceIdentifyLogicalSourceDocument', () => {
  let actor: ActorQuerySourceIdentifyLogicalSourceDocument;
  let context: IActionContext;
  let referenceFormulationActor: ActorResolveMappingSourceEmpty;
  let mediateDereference: jest.Mock;
  let mediateActor: jest.Mock<
    Promise<TestResult<ActorResolveMappingSource, undefined>>,
    [IActionResolveMappingSource]
  >;
  let logicalSource: IQuerySourceUnidentifiedLogicalSource;

  beforeEach(() => {
    referenceFormulationActor = new ActorResolveMappingSourceEmpty({ name: 'csv', bus: new Bus({ name: 'bus' }) });
    mediateDereference = jest.fn();
    mediateActor = jest.fn<Promise<TestResult<ActorResolveMappingSource, undefined>>, [IActionResolveMappingSource]>(
      async() => passTest(referenceFormulationActor),
    );
    const mediatorDereference: Pick<MediatorDereference, 'mediate'> = { mediate: mediateDereference };
    const mediatorResolveMappingSource: Pick<MediatorResolveMappingSource, 'mediateActor'> = { mediateActor };
    actor = new ActorQuerySourceIdentifyLogicalSourceDocument({
      name: 'actor',
      bus: new Bus({ name: 'bus' }),
      mediatorDereference: <MediatorDereference> mediatorDereference,
      mediatorResolveMappingSource: <MediatorResolveMappingSource> mediatorResolveMappingSource,
      mediatorMergeBindingsContext: getMockMediatorMergeBindingsContext(),
    });
    context = new ActionContext();
    logicalSource = {
      type: 'logicalSource',
      sourceType: RmlAlgebra.SourceTypes.DOCUMENT,
      value: 'data.csv',
      referenceFormulation: 'ex:CSV',
    };
  });

  it('should be an ActorQuerySourceIdentifyLogicalSource', () => {
    expect(actor).toBeInstanceOf(ActorQuerySourceIdentifyLogicalSource);
  });

  it('should test on documents with the actor of their reference formulation, before fetching data', async() => {
    const result = await actor.test({ logicalSource, context });
    expect(result).toPassTestVoid();
    expect(result.getSideData()).toBe(referenceFormulationActor);
    expect(mediateActor).toHaveBeenCalledWith(expect.objectContaining({
      referenceFormulation: 'ex:CSV',
      references: [],
      context,
    }));
    expect(mediateDereference).not.toHaveBeenCalled();
  });

  it('should not test on a reference formulation without actor', async() => {
    mediateActor.mockResolvedValue(failTest('unsupported reference formulation'));
    await expect(actor.test({ logicalSource, context })).resolves.toFailTest('unsupported reference formulation');
  });

  it('should not test on other source types than documents', async() => {
    await expect(actor.test({ logicalSource: { ...logicalSource, sourceType: 'database' }, context }))
      .resolves.toFailTest('actor only supports the source types document, not database');
  });

  it('should identify a document as a logical source that the actor of its reference formulation reads', async() => {
    const { source } = await actor.run({ logicalSource, context }, referenceFormulationActor);
    expect(source).toBeInstanceOf(QuerySourceLogicalSourceDocument);
    expect(source)
      .toMatchObject({ referenceValue: 'data.csv', referenceFormulation: 'ex:CSV', referenceFormulationActor });
    expect(mediateDereference).not.toHaveBeenCalled();
  });
});
