import { statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ActorQueryOperation } from '@comunica/bus-query-operation';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus, failTest, passTest } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import { MappingAlgebraFactory } from '@comunica/utils-mapping';
import { getSafeBindings } from '@comunica/utils-query-operation';
import { ArrayIterator } from 'asynciterator';
import { DataFactory } from 'rdf-data-factory';
import { ActorQueryOperationMappingSource } from '../lib/ActorQueryOperationMappingSource';
import '@comunica/utils-jest';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
const RAF = new MappingAlgebraFactory();
const BF = new BindingsFactory(DF);

describe('ActorQueryOperationMappingSource', () => {
  let actor: ActorQueryOperationMappingSource;
  let context: IActionContext;
  let mediatorDereference: any;
  let mediatorResolveMappingSource: any;
  let referenceFormulationActor: any;
  let sideData: any;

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
    sideData = { referenceFormulationActor };
    mediatorResolveMappingSource = { mediateActor: jest.fn(async() => passTest(referenceFormulationActor)) };
    actor = new ActorQueryOperationMappingSource({
      name: 'actor',
      bus: new Bus({ name: 'bus' }),
      mediatorQueryOperation: <any> {},
      mediatorDereference,
      mediatorResolveMappingSource,
      mediatorMergeBindingsContext: <any> { mediate: () => ({}) },
    });
    context = new ActionContext({ [KeysInitQuery.dataFactory.name]: DF });
  });

  it('should be an ActorQueryOperation', () => {
    expect(actor).toBeInstanceOf(ActorQueryOperation);
  });

  it('should choose the actor of the reference formulation in its test, before fetching data', async() => {
    const operation = RAF.createMappingSource('data.csv', 'ex:CSV', [], 'rows');
    const result = await actor.test({ operation, context });
    expect(result.isPassed()).toBe(true);
    expect(result.getSideData()).toEqual({ referenceFormulationActor });
    expect(mediatorResolveMappingSource.mediateActor).toHaveBeenCalledWith(expect.objectContaining({
      referenceFormulation: 'ex:CSV',
      iterator: 'rows',
      references: [],
    }));
    expect(mediatorDereference.mediate).not.toHaveBeenCalled();
  });

  it('should not test on an unsupported reference formulation', async() => {
    mediatorResolveMappingSource.mediateActor.mockResolvedValue(failTest('unsupported reference formulation'));
    await expect(actor.test({ operation: RAF.createMappingSource('data.csv', 'ex:XML', []), context }))
      .resolves.toFailTest('unsupported reference formulation');
  });

  it('should not test on other operations', async() => {
    await expect(actor.test({ operation: AF.createNop(), context })).resolves.toFailTest(
      'Actor actor only supports mappingsource operations, but got nop',
    );
  });

  it('should bind every combination of the referenced values of each record', async() => {
    const operation = RAF.createMappingSource('data.csv', 'ex:CSV', [
      { variable: DF.variable('id'), reference: 'id' },
      { variable: DF.variable('sameId'), reference: 'id' },
      { variable: DF.variable('tag'), reference: 'tag' },
    ], 'rows');
    const output = getSafeBindings(await actor.run({ operation, context }, sideData));

    expect(mediatorDereference.mediate).toHaveBeenCalledWith(expect.objectContaining({ url: 'data.csv' }));
    expect(referenceFormulationActor.runObservable).toHaveBeenCalledWith(expect.objectContaining({
      referenceFormulation: 'ex:CSV',
      data: 'data stream',
      dataSize: undefined,
      iterator: 'rows',
      references: [ 'id', 'tag' ],
    }), undefined);
    await expect(output.metadata()).resolves.toMatchObject({
      cardinality: { type: 'estimate', value: Number.POSITIVE_INFINITY },
      variables: [
        { variable: DF.variable('id'), canBeUndef: true },
        { variable: DF.variable('sameId'), canBeUndef: true },
        { variable: DF.variable('tag'), canBeUndef: true },
      ],
    });
    await expect(output.bindingsStream).toEqualBindingsStream([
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

  it('should take the estimated number of records as cardinality', async() => {
    referenceFormulationActor.runObservable
      .mockResolvedValue({ referencedValues: new ArrayIterator([], { autoStart: false }), estimatedRecordCount: 12 });
    const operation = RAF.createMappingSource('data.csv', 'ex:CSV', []);
    const output = getSafeBindings(await actor.run({ operation, context }, sideData));
    await expect(output.metadata()).resolves.toMatchObject({ cardinality: { type: 'estimate', value: 12 }});
  });

  it('should never estimate zero records', async() => {
    referenceFormulationActor.runObservable
      .mockResolvedValue({ referencedValues: new ArrayIterator([], { autoStart: false }), estimatedRecordCount: 0 });
    const operation = RAF.createMappingSource('data.csv', 'ex:CSV', []);
    const output = getSafeBindings(await actor.run({ operation, context }, sideData));
    await expect(output.metadata()).resolves.toMatchObject({ cardinality: { type: 'estimate', value: 1 }});
  });

  describe('getDataSize', () => {
    it('should take the content length of a response', async() => {
      const headers = new Headers({ 'content-length': '123' });
      await expect(ActorQueryOperationMappingSource.getDataSize('http://example.org/data.csv', headers))
        .resolves.toBe(123);
    });

    it('should take the size of a local file', async() => {
      await expect(ActorQueryOperationMappingSource.getDataSize(pathToFileURL(__filename).href))
        .resolves.toBe(statSync(__filename).size);
    });

    it('should give no size for something that is not a regular file', async() => {
      await expect(ActorQueryOperationMappingSource.getDataSize(pathToFileURL(__dirname).href))
        .resolves.toBeUndefined();
    });

    it('should give no size for a missing file or another URL', async() => {
      await expect(ActorQueryOperationMappingSource.getDataSize(pathToFileURL(join(__dirname, 'missing.csv')).href))
        .resolves.toBeUndefined();
      await expect(ActorQueryOperationMappingSource.getDataSize('file:///missing/data.csv')).resolves.toBeUndefined();
      await expect(ActorQueryOperationMappingSource.getDataSize('http://example.org/data.csv', new Headers()))
        .resolves.toBeUndefined();
    });
  });
});
