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
import { MappingAlgebraFactory, TypesMapping } from '@comunica/utils-mapping';
import { getMetadataBindings } from '@comunica/utils-metadata';
import { ArrayIterator } from 'asynciterator';
import { DataFactory } from 'rdf-data-factory';
import { Readable } from 'readable-stream';
import { QuerySourceLogicalSource } from '../lib/QuerySourceLogicalSource';

const DF = new DataFactory();
const RAF = new MappingAlgebraFactory();
const BF = new BindingsFactory(DF);

/**
 * A reference formulation of which the records are given.
 */
class ActorResolveMappingSourceRecords extends ActorResolveMappingSource {
  public readonly referenceFormulation = 'ex:CSV';
  public output!: IActorResolveMappingSourceOutput;

  public async run(): Promise<IActorResolveMappingSourceOutput> {
    return this.output;
  }
}

describe('QuerySourceLogicalSource', () => {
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

  it('should bind every combination of the referenced values of each record', async() => {
    const operation = RAF.createMappingSource({ source }, [
      { variable: DF.variable('id'), reference: 'id' },
      { variable: DF.variable('sameId'), reference: 'id' },
      { variable: DF.variable('tag'), reference: 'tag' },
    ], 'rows');
    const run = jest.spyOn(referenceFormulationActor, 'run');
    const bindingsStream = source.queryBindings(operation, context);

    await expect(getMetadataBindings(bindingsStream)()).resolves.toMatchObject({
      cardinality: { type: 'estimate', value: Number.POSITIVE_INFINITY },
      variables: [
        { variable: DF.variable('id'), canBeUndef: true },
        { variable: DF.variable('sameId'), canBeUndef: true },
        { variable: DF.variable('tag'), canBeUndef: true },
      ],
    });
    expect(mediateDereference).toHaveBeenCalledWith({ url: 'data.csv', context });
    const action: IActionResolveMappingSource = {
      referenceFormulation: 'ex:CSV',
      data,
      dataSize: undefined,
      iterator: 'rows',
      references: [ 'id', 'tag' ],
      context,
    };
    expect(run).toHaveBeenCalledWith(action, undefined);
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
      BF.bindings([
        [ DF.variable('id'), DF.literal('2') ],
        [ DF.variable('sameId'), DF.literal('2') ],
      ]),
      BF.bindings([
        [ DF.variable('id'), DF.literal('3') ],
        [ DF.variable('sameId'), DF.literal('3') ],
      ]),
    ]);
  });

  it('should fail the bindings after their metadata if the data can not be read', async() => {
    mediateDereference.mockRejectedValue(new Error('data.csv does not exist'));
    const bindingsStream = source.queryBindings(RAF.createMappingSource({ source }, []), context);
    await expect(getMetadataBindings(bindingsStream)()).resolves
      .toMatchObject({ cardinality: { type: 'estimate', value: Number.POSITIVE_INFINITY }});
    await expect(bindingsStream.toArray()).rejects.toThrow('data.csv does not exist');
  });

  it('should close the data if the reference formulation rejects it', async() => {
    const close = jest.fn();
    data = Object.assign(Readable.from([]), { close });
    jest.spyOn(referenceFormulationActor, 'run').mockRejectedValue(new Error('Invalid reference'));
    const bindingsStream = source.queryBindings(RAF.createMappingSource({ source }, []), context);
    await expect(bindingsStream.toArray()).rejects.toThrow('Invalid reference');
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('should close the data if its size can not be determined', async() => {
    const close = jest.fn();
    data = Object.assign(Readable.from([]), { close });
    const getDataSize = jest.spyOn(QuerySourceLogicalSource, 'getDataSize').mockRejectedValue(new Error('No size'));
    const bindingsStream = source.queryBindings(RAF.createMappingSource({ source }, []), context);
    await expect(bindingsStream.toArray()).rejects.toThrow('No size');
    expect(close).toHaveBeenCalledTimes(1);
    getDataSize.mockRestore();
  });

  it('should keep the error of the reference formulation if closing the data fails', async() => {
    data = Object.assign(Readable.from([]), { close: jest.fn().mockRejectedValue(new Error('Can not close')) });
    jest.spyOn(referenceFormulationActor, 'run').mockRejectedValue(new Error('Invalid reference'));
    const bindingsStream = source.queryBindings(RAF.createMappingSource({ source }, []), context);
    await expect(bindingsStream.toArray()).rejects.toThrow('Invalid reference');
  });

  it.each([[ 12, 12 ], [ 0, 1 ]])('should estimate %s records as a cardinality of %s', async(records, cardinality) => {
    referenceFormulationActor.output = {
      referencedValues: new ArrayIterator<MappingReferencedValues>([], { autoStart: false }),
      estimatedRecordCount: records,
    };
    const bindingsStream = source.queryBindings(RAF.createMappingSource({ source }, []), context);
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
