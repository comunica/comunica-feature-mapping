import type { IActionQuerySourceIdentify, MediatorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext, IQuerySource, IQuerySourceWrapper } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import type { MappingSource } from '@comunica/utils-mapping';
import { KeysMapping, MappingAlgebraFactory } from '@comunica/utils-mapping';
import { assignOperationSource, getOperationSource } from '@comunica/utils-query-operation';
import { DataFactory } from 'rdf-data-factory';
import { ActorOptimizeQueryOperationAssignLogicalSources } from '../lib';
import '@comunica/utils-jest';

const DF = new DataFactory();
const AF = new MappingAlgebraFactory(DF);

describe('ActorOptimizeQueryOperationAssignLogicalSources', () => {
  let actor: ActorOptimizeQueryOperationAssignLogicalSources;
  let context: IActionContext;
  let mediate: jest.Mock<Promise<{ querySource: IQuerySourceWrapper }>, [IActionQuerySourceIdentify]>;

  function createMappingSource(sourceUrl: string): MappingSource {
    return <MappingSource> AF.createMappingSource({ sourceUrl, referenceFormulation: 'ex:CSV' }, []);
  }

  beforeEach(() => {
    mediate = jest.fn(async({ querySourceUnidentified }) =>
      ({ querySource: { source: <IQuerySource> <unknown> { referenceValue: querySourceUnidentified.value }}}));
    actor = new ActorOptimizeQueryOperationAssignLogicalSources({
      name: 'actor',
      bus: new Bus({ name: 'bus' }),
      mediatorQuerySourceIdentify: <MediatorQuerySourceIdentify> <unknown> { mediate },
    });
    context = new ActionContext();
  });

  it('should test, except on view definitions', async() => {
    await expect(actor.test({ operation: AF.createNop(), context })).resolves.toPassTestVoid();
    await expect(actor.test({ operation: AF.createNop(), context: context.set(KeysMapping.viewDefinitions, true) }))
      .resolves.toFailTest('actor does not assign query sources in view definitions');
  });

  it('should assign one query source per logical source, to SOURCE operations without one', async() => {
    const assigned = assignOperationSource(createMappingSource('c.csv'), { source: <IQuerySource> {}});
    const { operation } = await actor.run({
      operation: AF.createJoin([
        createMappingSource('a.csv'),
        createMappingSource('a.csv'),
        createMappingSource('b.csv'),
        assigned,
      ]),
      context,
    });
    const sources = (<Algebra.Join> operation).input.map(getOperationSource);
    expect(sources[0]).toBe(sources[1]);
    expect(sources[0]?.source.referenceValue).toBe('a.csv');
    expect(sources[2]?.source.referenceValue).toBe('b.csv');
    expect(sources[3]).toBe(getOperationSource(assigned));
    expect(mediate).toHaveBeenCalledTimes(2);
    expect(mediate).toHaveBeenCalledWith({
      querySourceUnidentified: { type: 'logicalSource', value: 'a.csv', referenceFormulation: 'ex:CSV' },
      context,
    });
  });
});
