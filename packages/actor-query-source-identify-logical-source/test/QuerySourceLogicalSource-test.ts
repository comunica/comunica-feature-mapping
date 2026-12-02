import { statSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import { MappingAlgebraFactory, TypesMapping } from '@comunica/utils-mapping';
import { getMetadataBindings } from '@comunica/utils-metadata';
import { ArrayIterator } from 'asynciterator';
import { DataFactory } from 'rdf-data-factory';
import { QuerySourceLogicalSource } from '../lib/QuerySourceLogicalSource';
import '@comunica/utils-jest';

const DF = new DataFactory();
const RAF = new MappingAlgebraFactory();
const BF = new BindingsFactory(DF);

describe('QuerySourceLogicalSource', () => {
  let source: QuerySourceLogicalSource;
  let context: IActionContext;
  let mediatorDereference: any;
  let referenceFormulationActor: any;

  beforeEach(() => {
    mediatorDereference = { mediate: jest.fn(async() => ({ data: 'data stream', url: 'http://example.org/data.csv' })) };
    referenceFormulationActor = {
      runObservable: jest.fn(async() => ({
        referencedValues: new ArrayIterator([
          { id: [ DF.literal('1') ], tag: [ DF.literal('a'), DF.literal('b') ]},
          { id: [ DF.literal('2') ]},
          { id: [ DF.literal('3') ], tag: []},
        ], { autoStart: false }),
      })),
    };
    source = new QuerySourceLogicalSource(
      'data.csv',
      'ex:CSV',
      referenceFormulationActor,
      mediatorDereference,
      <any> { mediate: () => ({}) },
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
    expect(() => source.queryQuads()).toThrow(`${source.toString()} does not support construct operations`);
    expect(() => source.queryBoolean()).toThrow(`${source.toString()} does not support ask operations`);
    expect(() => source.queryVoid()).toThrow(`${source.toString()} does not support update operations`);
  });

  it('should bind every combination of the referenced values of each record', async() => {
    const operation = RAF.createMappingSource({ source }, [
      { variable: DF.variable('id'), reference: 'id' },
      { variable: DF.variable('sameId'), reference: 'id' },
      { variable: DF.variable('tag'), reference: 'tag' },
    ], 'rows');
    const bindingsStream = source.queryBindings(operation, context);

    await expect(getMetadataBindings(bindingsStream)()).resolves.toMatchObject({
      cardinality: { type: 'estimate', value: Number.POSITIVE_INFINITY },
      variables: [
        { variable: DF.variable('id'), canBeUndef: true },
        { variable: DF.variable('sameId'), canBeUndef: true },
        { variable: DF.variable('tag'), canBeUndef: true },
      ],
    });
    expect(mediatorDereference.mediate).toHaveBeenCalledWith({ url: 'data.csv', context });
    expect(referenceFormulationActor.runObservable).toHaveBeenCalledWith({
      referenceFormulation: 'ex:CSV',
      data: 'data stream',
      dataSize: undefined,
      iterator: 'rows',
      references: [ 'id', 'tag' ],
      context,
    }, undefined);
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
    mediatorDereference.mediate.mockRejectedValue(new Error('data.csv does not exist'));
    const bindingsStream = source.queryBindings(RAF.createMappingSource({ source }, []), context);
    await expect(getMetadataBindings(bindingsStream)()).resolves
      .toMatchObject({ cardinality: { type: 'estimate', value: Number.POSITIVE_INFINITY }});
    await expect(bindingsStream.toArray()).rejects.toThrow('data.csv does not exist');
  });

  it.each([[ 12, 12 ], [ 0, 1 ]])('should estimate %s records as a cardinality of %s', async(records, cardinality) => {
    referenceFormulationActor.runObservable.mockResolvedValue({
      referencedValues: new ArrayIterator([], { autoStart: false }),
      estimatedRecordCount: records,
    });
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
      await expect(QuerySourceLogicalSource.getDataSize('file:///missing/data.csv')).resolves.toBeUndefined();
      await expect(QuerySourceLogicalSource.getDataSize('http://example.org/data.csv', new Headers()))
        .resolves.toBeUndefined();
    });
  });
});
