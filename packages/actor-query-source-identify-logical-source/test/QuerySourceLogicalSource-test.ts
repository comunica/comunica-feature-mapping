import { statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { IActionDereference, IActorDereferenceOutput, MediatorDereference } from '@comunica/bus-dereference';
import type {
  IActionResolveMappingSource,
  IActorResolveMappingSourceOutput,
  MappingReferencedValues,
} from '@comunica/bus-resolve-mapping-source';
import { ActorResolveMappingSource } from '@comunica/bus-resolve-mapping-source';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import { getMockMediatorMergeBindingsContext } from '@comunica/utils-jest';
import { MappingAlgebraFactory, RmlAlgebra, TypesMapping } from '@comunica/utils-mapping';
import { getMetadataBindings } from '@comunica/utils-metadata';
import { ArrayIterator } from 'asynciterator';
import { DataFactory } from 'rdf-data-factory';
import { Readable } from 'readable-stream';
import { QuerySourceLogicalSource } from '../lib/QuerySourceLogicalSource';

const DF = new DataFactory();
const RAF = new MappingAlgebraFactory();
const BF = new BindingsFactory(DF);

/**
 * A reference formulation of which the records are given, which fetches the data like a format.
 */
class ActorResolveMappingSourceRecords extends ActorResolveMappingSource {
  public readonly referenceFormulations = [ 'ex:CSV' ];
  public output!: IActorResolveMappingSourceOutput;

  public async run(action: IActionResolveMappingSource): Promise<IActorResolveMappingSourceOutput> {
    await action.fetchData();
    return this.output;
  }
}

/**
 * Fetch the data of an action, and reject it as a reference formulation that rejects the references.
 * @param action The action.
 * @return A promise that rejects.
 */
async function fetchAndReject(action: IActionResolveMappingSource): Promise<never> {
  await action.fetchData();
  throw new Error('Invalid reference');
}

describe('QuerySourceLogicalSource', () => {
  const logicalSource = {
    sourceType: RmlAlgebra.SourceTypes.DOCUMENT,
    sourceUrl: 'data.csv',
    referenceFormulation: 'ex:CSV',
  };
  let source: QuerySourceLogicalSource;
  let context: IActionContext;
  let data: Readable;
  let mediateDereference: jest.Mock<Promise<IActorDereferenceOutput>, [IActionDereference]>;
  let referenceFormulationActor: ActorResolveMappingSourceRecords;

  beforeEach(() => {
    data = Readable.from([]);
    mediateDereference = jest.fn<Promise<IActorDereferenceOutput>, [IActionDereference]>(async() =>
      ({ data, url: 'http://example.org/data.csv', exists: true, requestTime: 0, status: 200 }));
    const mediatorDereference: Pick<MediatorDereference, 'mediate'> = { mediate: mediateDereference };
    referenceFormulationActor = new ActorResolveMappingSourceRecords({ name: 'actor', bus: new Bus({ name: 'bus' }) });
    referenceFormulationActor.output = {
      referencedValues: new ArrayIterator<MappingReferencedValues>([
        { id: [ DF.literal('1') ], tag: [ DF.literal('a'), DF.literal('b') ]},
        { id: [ DF.literal('2') ]},
        { id: [ DF.literal('3') ], tag: []},
      ], { autoStart: false }),
    };
    source = new QuerySourceLogicalSource(
      'data.csv',
      RmlAlgebra.SourceTypes.DOCUMENT,
      'ex:CSV',
      referenceFormulationActor,
      <MediatorDereference> mediatorDereference,
      getMockMediatorMergeBindingsContext(),
    );
    context = new ActionContext({ [KeysInitQuery.dataFactory.name]: DF });
  });

  it('should describe itself', async() => {
    expect(source.referenceValue).toBe('data.csv');
    expect(source.toString()).toBe('QuerySourceLogicalSource(data.csv)');
    await expect(source.getFilterFactor()).resolves.toBe(0);
  });

  it('should only accept mapping source operations', async() => {
    await expect(source.getSelectorShape()).resolves.toEqual({
      type: 'operation',
      operation: { operationType: 'type', type: TypesMapping.MAPPING_SOURCE },
    });
  });

  it('should bind every combination of the referenced values of each record that has them all', async() => {
    const operation = RAF.createMappingSource({ ...logicalSource, iterator: 'rows' }, [
      { variable: DF.variable('id'), reference: 'id' },
      { variable: DF.variable('sameId'), reference: 'id' },
      { variable: DF.variable('tag'), reference: 'tag' },
    ]);
    const run = jest.spyOn(referenceFormulationActor, 'run');
    const bindingsStream = source.queryBindings(operation, context);

    await expect(getMetadataBindings(bindingsStream)()).resolves.toMatchObject({
      cardinality: { type: 'estimate', value: Number.POSITIVE_INFINITY },
      variables: [
        { variable: DF.variable('id'), canBeUndef: false },
        { variable: DF.variable('sameId'), canBeUndef: false },
        { variable: DF.variable('tag'), canBeUndef: false },
      ],
    });
    expect(mediateDereference).toHaveBeenCalledWith({ url: 'data.csv', context });
    expect(run).toHaveBeenCalledWith({
      referenceFormulation: 'ex:CSV',
      sourceType: RmlAlgebra.SourceTypes.DOCUMENT,
      sourceUrl: 'data.csv',
      fetchData: expect.any(Function),
      iterator: 'rows',
      references: [ 'id', 'tag' ],
      context,
    }, undefined);
    await expect(run.mock.calls[0][0].fetchData()).resolves.toEqual({ data, dataSize: undefined });
    await expect(bindingsStream).toEqualBindingsStream([
      BF.bindings([
        [ DF.variable('id'), DF.literal('1') ],
        [ DF.variable('sameId'), DF.literal('1') ],
        [ DF.variable('tag'), DF.literal('a') ],
      ]),
      BF.bindings([
        [ DF.variable('id'), DF.literal('1') ],
        [ DF.variable('sameId'), DF.literal('1') ],
        [ DF.variable('tag'), DF.literal('b') ],
      ]),
    ]);
  });

  it('should bind the position of each record, also counting the records without bindings', async() => {
    const operation = RAF.createMappingSource(
      logicalSource,
      [{ variable: DF.variable('tag'), reference: 'tag' }],
      DF.variable('record'),
    );
    const bindingsStream = source.queryBindings(operation, context);

    await expect(getMetadataBindings(bindingsStream)()).resolves.toMatchObject({
      variables: [
        { variable: DF.variable('tag'), canBeUndef: false },
        { variable: DF.variable('record'), canBeUndef: false },
      ],
    });
    const position = DF.literal('0', DF.namedNode('http://www.w3.org/2001/XMLSchema#integer'));
    await expect(bindingsStream).toEqualBindingsStream([
      BF.bindings([[ DF.variable('record'), position ], [ DF.variable('tag'), DF.literal('a') ]]),
      BF.bindings([[ DF.variable('record'), position ], [ DF.variable('tag'), DF.literal('b') ]]),
    ]);
  });

  it('should bind the positions of records without references', async() => {
    const operation = RAF.createMappingSource(logicalSource, [], DF.variable('record'));
    const xsdInteger = DF.namedNode('http://www.w3.org/2001/XMLSchema#integer');
    await expect(source.queryBindings(operation, context)).toEqualBindingsStream([ '0', '1', '2' ]
      .map(position => BF.bindings([[ DF.variable('record'), DF.literal(position, xsdInteger) ]])));
  });

  it('should fail the bindings after their metadata if the data can not be read', async() => {
    mediateDereference.mockRejectedValue(new Error('data.csv does not exist'));
    const bindingsStream = source.queryBindings(RAF.createMappingSource(logicalSource, []), context);
    await expect(getMetadataBindings(bindingsStream)()).resolves
      .toMatchObject({ cardinality: { type: 'estimate', value: Number.POSITIVE_INFINITY }});
    await expect(bindingsStream.toArray()).rejects.toThrow('data.csv does not exist');
  });

  it('should not fetch the data for a reference formulation that queries the source', async() => {
    jest.spyOn(referenceFormulationActor, 'run').mockResolvedValue(referenceFormulationActor.output);
    await expect(source.queryBindings(RAF.createMappingSource(logicalSource, []), context).toArray())
      .resolves.toHaveLength(3);
    expect(mediateDereference).not.toHaveBeenCalled();
  });

  it('should fetch the data once for an actor that fetches it more often', async() => {
    jest.spyOn(referenceFormulationActor, 'run').mockImplementation(async(action) => {
      await expect(action.fetchData()).resolves.toBe(await action.fetchData());
      return referenceFormulationActor.output;
    });
    await source.queryBindings(RAF.createMappingSource(logicalSource, []), context).toArray();
    expect(mediateDereference).toHaveBeenCalledTimes(1);
  });

  it('should fetch no data of a SPARQL endpoint', async() => {
    source = new QuerySourceLogicalSource(
      'http://example.org/sparql',
      RmlAlgebra.SourceTypes.SPARQL_ENDPOINT,
      'ex:CSV',
      referenceFormulationActor,
      <MediatorDereference> <unknown> { mediate: mediateDereference },
      getMockMediatorMergeBindingsContext(),
    );
    const bindingsStream = source.queryBindings(RAF.createMappingSource(logicalSource, []), context);
    await expect(bindingsStream.toArray()).rejects
      .toThrow('The SPARQL endpoint http://example.org/sparql has no data of ex:CSV');
    expect(mediateDereference).not.toHaveBeenCalled();
  });

  it('should close the data if the reference formulation rejects it', async() => {
    const close = jest.fn();
    data = Object.assign(Readable.from([]), { close });
    jest.spyOn(referenceFormulationActor, 'run').mockImplementation(fetchAndReject);
    const bindingsStream = source.queryBindings(RAF.createMappingSource(logicalSource, []), context);
    await expect(bindingsStream.toArray()).rejects.toThrow('Invalid reference');
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('should close the data if its size can not be determined', async() => {
    const close = jest.fn();
    data = Object.assign(Readable.from([]), { close });
    const getDataSize = jest.spyOn(QuerySourceLogicalSource, 'getDataSize').mockRejectedValue(new Error('No size'));
    const bindingsStream = source.queryBindings(RAF.createMappingSource(logicalSource, []), context);
    await expect(bindingsStream.toArray()).rejects.toThrow('No size');
    expect(close).toHaveBeenCalledTimes(1);
    getDataSize.mockRestore();
  });

  it('should keep the error of the reference formulation if closing the data fails', async() => {
    data = Object.assign(Readable.from([]), { close: jest.fn().mockRejectedValue(new Error('Can not close')) });
    jest.spyOn(referenceFormulationActor, 'run').mockImplementation(fetchAndReject);
    const bindingsStream = source.queryBindings(RAF.createMappingSource(logicalSource, []), context);
    await expect(bindingsStream.toArray()).rejects.toThrow('Invalid reference');
  });

  it.each([[ 12, 12 ], [ 0, 1 ]])('should estimate %s records as a cardinality of %s', async(records, cardinality) => {
    referenceFormulationActor.output = {
      referencedValues: new ArrayIterator<MappingReferencedValues>([], { autoStart: false }),
      estimatedRecordCount: records,
    };
    const bindingsStream = source.queryBindings(RAF.createMappingSource(logicalSource, []), context);
    await expect(getMetadataBindings(bindingsStream)()).resolves
      .toMatchObject({ cardinality: { type: 'estimate', value: cardinality }});
  });

  describe('getDataSize', () => {
    it('should take the content length of a response', async() => {
      const headers = new Headers({ 'content-length': '123' });
      await expect(QuerySourceLogicalSource.getDataSize('http://example.org/data.csv', headers)).resolves.toBe(123);
    });

    it('should take the size of a local file', async() => {
      await expect(QuerySourceLogicalSource.getDataSize(pathToFileURL(__filename).href))
        .resolves.toBe(statSync(__filename).size);
    });

    it('should give no size for something that is not a regular file', async() => {
      await expect(QuerySourceLogicalSource.getDataSize(pathToFileURL(__dirname).href)).resolves.toBeUndefined();
    });

    it('should give no size for a missing file or another URL', async() => {
      await expect(QuerySourceLogicalSource.getDataSize(pathToFileURL(join(__dirname, 'missing.csv')).href))
        .resolves.toBeUndefined();
      await expect(QuerySourceLogicalSource.getDataSize('file:///missing/data.csv')).resolves.toBeUndefined();
      await expect(QuerySourceLogicalSource.getDataSize('http://example.org/data.csv', new Headers()))
        .resolves.toBeUndefined();
    });
  });
});
