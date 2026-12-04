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
import { MappingAlgebraFactory, TypesMapping } from '@comunica/utils-mapping';
import { getMetadataBindings } from '@comunica/utils-metadata';
import type * as RDF from '@rdfjs/types';
import { ArrayIterator } from 'asynciterator';
import { DataFactory } from 'rdf-data-factory';
import { Readable } from 'readable-stream';
import { QuerySourceLogicalSource } from '../lib/QuerySourceLogicalSource';
import '@comunica/utils-jest';

const DF = new DataFactory();
const RAF = new MappingAlgebraFactory();
const BF = new BindingsFactory(DF);

/**
 * A reference formulation of which the records are given, with a hundred bytes per record.
 */
class ActorResolveMappingSourceRecords extends ActorResolveMappingSource {
  public readonly referenceFormulation = 'ex:CSV';
  public output!: IActorResolveMappingSourceOutput;

  public async run(): Promise<IActorResolveMappingSourceOutput> {
    return this.output;
  }

  public override estimateRecordCount(dataSize: number): number {
    return dataSize / 100;
  }
}

describe('QuerySourceLogicalSource', () => {
  let source: QuerySourceLogicalSource;
  let context: IActionContext;
  let data: Readable;
  let mediateDereference: jest.Mock<Promise<IActorDereferenceOutput>, [IActionDereference]>;
  let referenceFormulationActor: ActorResolveMappingSourceRecords;

  /**
   * Create the output of dereferencing the data.
   * @param output The entries that differ from those of an existing document without headers.
   * @return The output.
   */
  function createDereferenceOutput(output: Partial<IActorDereferenceOutput> = {}): IActorDereferenceOutput {
    return { data, url: 'http://example.org/data.csv', exists: true, requestTime: 0, status: 200, ...output };
  }

  /**
   * Get the cardinality of the bindings of the source, without reading them.
   * @return The cardinality in the metadata of the bindings.
   */
  async function getCardinality(): Promise<RDF.QueryResultCardinality> {
    const bindingsStream = source.queryBindings(RAF.createMappingSource({ source }, []), context);
    return (await getMetadataBindings(bindingsStream)()).cardinality;
  }

  beforeEach(() => {
    data = Readable.from([]);
    mediateDereference = jest.fn<Promise<IActorDereferenceOutput>, [IActionDereference]>(
      async() => createDereferenceOutput(),
    );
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
      BF,
    );
    context = new ActionContext({ [KeysInitQuery.dataFactory.name]: DF });
  });

  it('should describe itself', async() => {
    expect(source.referenceValue).toBe('data.csv');
    expect(source.toString()).toBe('QuerySourceLogicalSource(data.csv)');
    await expect(source.getFilterFactor()).resolves.toBe(0);
  });

  it('should only accept mapping source operations', async() => {
    await expect(source.getSelectorShape(context)).resolves.toEqual({
      type: 'operation',
      operation: { operationType: 'type', type: TypesMapping.MAPPING_SOURCE },
    });
  });

  it('should bind every combination of the referenced values of each record, once the bindings are read', async() => {
    const operation = RAF.createMappingSource({ source }, [
      { variable: DF.variable('id'), reference: 'id' },
      { variable: DF.variable('sameId'), reference: 'id' },
      { variable: DF.variable('tag'), reference: 'tag' },
    ], 'rows');
    const run = jest.spyOn(referenceFormulationActor, 'run');
    const bindingsStream = source.queryBindings(operation, context);

    // The metadata is there at once, and the data is not fetched for it
    expect(bindingsStream.getProperty('metadata')).toMatchObject({
      cardinality: { type: 'estimate', value: Number.POSITIVE_INFINITY },
      variables: [
        { variable: DF.variable('id'), canBeUndef: true },
        { variable: DF.variable('sameId'), canBeUndef: true },
        { variable: DF.variable('tag'), canBeUndef: true },
      ],
    });
    await new Promise(setImmediate);
    expect(mediateDereference).not.toHaveBeenCalled();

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
    expect(mediateDereference).toHaveBeenCalledTimes(1);
    expect(mediateDereference).toHaveBeenCalledWith({ url: 'data.csv', context });
    const action: IActionResolveMappingSource = {
      referenceFormulation: 'ex:CSV',
      data,
      iterator: 'rows',
      references: [ 'id', 'tag' ],
      context,
    };
    expect(run).toHaveBeenCalledWith(action, undefined);
  });

  it('should fail the bindings when they are read if the data can not be read', async() => {
    mediateDereference.mockRejectedValue(new Error('data.csv does not exist'));
    const bindingsStream = source.queryBindings(RAF.createMappingSource({ source }, []), context);
    await expect(getMetadataBindings(bindingsStream)()).resolves
      .toMatchObject({ cardinality: { type: 'estimate', value: Number.POSITIVE_INFINITY }});
    await expect(bindingsStream.toArray()).rejects.toThrow('data.csv does not exist');
  });

  it('should not fetch the data of bindings that are closed unread', async() => {
    source.queryBindings(RAF.createMappingSource({ source }, []), context).destroy();
    await new Promise(setImmediate);
    expect(mediateDereference).not.toHaveBeenCalled();
  });

  it('should close the records of bindings that are closed while the data is fetched', async() => {
    let resolveDereference!: (output: IActorDereferenceOutput) => void;
    const fetching = new Promise<void>((resolveFetching) => {
      mediateDereference.mockImplementation(() => {
        resolveFetching();
        return new Promise((resolve) => {
          resolveDereference = resolve;
        });
      });
    });
    const bindingsStream = source.queryBindings(RAF.createMappingSource({ source }, []), context);
    // Reading starts fetching the data
    bindingsStream.on('data', jest.fn());
    await fetching;

    bindingsStream.destroy();
    resolveDereference(createDereferenceOutput());
    await new Promise(setImmediate);
    expect(referenceFormulationActor.output.referencedValues.done).toBe(true);
  });

  describe('once its selector shape is asked for', () => {
    it.each([
      [ 1_200, 12 ],
      // An input without results would be taken as proof of an empty join
      [ 0, 1 ],
    ])('should estimate data of %s bytes as a cardinality of %s, without fetching the data', async(size, value) => {
      mediateDereference
        .mockResolvedValue(createDereferenceOutput({ headers: new Headers({ 'content-length': `${size}` }) }));
      await source.getSelectorShape(context);
      expect(mediateDereference).toHaveBeenCalledWith({ url: 'data.csv', method: 'HEAD', context });
      // What is opened to ask for the size is closed unread
      expect(data.destroyed).toBe(true);
      await expect(getCardinality()).resolves.toEqual({ type: 'estimate', value });
    });

    it('should look up the size of the data once', async() => {
      await source.getSelectorShape(context);
      await source.getSelectorShape(context);
      expect(mediateDereference).toHaveBeenCalledTimes(1);
    });

    it.each<[string, Partial<IActorDereferenceOutput>]>([
      [ 'without size', { data: undefined }],
      [ 'that does not exist', { exists: false, headers: new Headers({ 'content-length': '1200' }) }],
    ])('should not estimate the cardinality of data %s', async(_, output) => {
      mediateDereference.mockResolvedValue(createDereferenceOutput(output));
      await source.getSelectorShape(context);
      await expect(getCardinality()).resolves.toEqual({ type: 'estimate', value: Number.POSITIVE_INFINITY });
    });

    it('should not estimate the cardinality of data that can not be read, which fails when it is read', async() => {
      mediateDereference.mockRejectedValue(new Error('data.csv does not exist'));
      await expect(source.getSelectorShape(context)).resolves.toBeTruthy();
      await expect(getCardinality()).resolves.toEqual({ type: 'estimate', value: Number.POSITIVE_INFINITY });
    });

    it('should not estimate the cardinality if the reference formulation can not', async() => {
      mediateDereference
        .mockResolvedValue(createDereferenceOutput({ headers: new Headers({ 'content-length': '1200' }) }));
      jest.spyOn(referenceFormulationActor, 'estimateRecordCount').mockReturnValue(<number> <unknown> undefined);
      await source.getSelectorShape(context);
      await expect(getCardinality()).resolves.toEqual({ type: 'estimate', value: Number.POSITIVE_INFINITY });
    });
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
