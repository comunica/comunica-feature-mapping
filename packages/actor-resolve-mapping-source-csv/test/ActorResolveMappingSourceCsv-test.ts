import { ActorResolveMappingSource } from '@comunica/bus-resolve-mapping-source';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import { DataFactory } from 'rdf-data-factory';
import { Readable } from 'readable-stream';
import { ActorResolveMappingSourceCsv } from '../lib/ActorResolveMappingSourceCsv';
import { MappingSourceResolverCsv } from '../lib/MappingSourceResolverCsv';
import '@comunica/utils-jest';

const DF = new DataFactory();

describe('ActorResolveMappingSourceCsv', () => {
  let bus: any;
  let actor: ActorResolveMappingSourceCsv;
  let context: IActionContext;

  beforeEach(() => {
    bus = new Bus({ name: 'bus' });
    actor = new ActorResolveMappingSourceCsv({ name: 'actor', bus, estimatedBytesPerRecord: 10 });
    context = new ActionContext({ [KeysInitQuery.dataFactory.name]: DF });
  });

  it('should be an ActorResolveMappingSource', () => {
    expect(actor).toBeInstanceOf(ActorResolveMappingSource);
  });

  describe('test', () => {
    it('should pass on the CSV reference formulation', async() => {
      await expect(actor.test({
        referenceFormulation: 'http://w3id.org/rml/CSV',
        context,
      })).resolves.toPassTestVoid();
    });

    it('should fail on another reference formulation', async() => {
      await expect(actor.test({
        referenceFormulation: 'http://w3id.org/rml/JSONPath',
        context,
      })).resolves.toFailTest('actor only supports the reference formulation http://w3id.org/rml/CSV');
    });
  });

  describe('run', () => {
    it('should give the resolver of CSV, with the estimated record size of the actor', async() => {
      const output = await actor.run({ referenceFormulation: 'http://w3id.org/rml/CSV', context });
      expect(output.mappingSourceResolver).toBeInstanceOf(MappingSourceResolverCsv);
      expect(output.mappingSourceResolver).toMatchObject({ estimatedBytesPerRecord: 10 });
    });
  });
});

describe('MappingSourceResolverCsv', () => {
  let mappingSourceResolver: MappingSourceResolverCsv;
  let context: IActionContext;

  beforeEach(() => {
    mappingSourceResolver = new MappingSourceResolverCsv(10);
    context = new ActionContext({ [KeysInitQuery.dataFactory.name]: DF });
  });

  describe('getReferenceFacts', () => {
    it('should declare a column to have at most one value per row, which is an xsd:string', () => {
      expect(mappingSourceResolver.getReferenceFacts('id'))
        .toEqual({ isSingleValued: true, naturalDatatypes: [ 'http://www.w3.org/2001/XMLSchema#string' ]});
    });

    it('should give the values that it declares', async() => {
      const { referencedValues } = await mappingSourceResolver
        .resolveRecords({ data: Readable.from([ 'id\n1\n' ]), references: [ 'id' ], context });
      const [{ id }] = await referencedValues.toArray();
      const { isSingleValued, naturalDatatypes } = mappingSourceResolver.getReferenceFacts('id');
      expect(isSingleValued).toBe(true);
      expect(id.map(value => value.datatype.value)).toEqual(naturalDatatypes);
    });
  });

  describe('resolveRecords', () => {
    it('should give the referenced cells of each row', async() => {
      const { referencedValues, recordCount } = await mappingSourceResolver.resolveRecords({
        data: Readable.from([ 'id,name,city\n1,"Alice, PhD",Ghent\n\n2,Bob,\n' ]),
        references: [ 'id', 'city' ],
        context,
      });
      expect(recordCount).toBeUndefined();
      await expect(referencedValues.toArray()).resolves.toEqual([
        { id: [ DF.literal('1') ], city: [ DF.literal('Ghent') ]},
        { id: [ DF.literal('2') ]},
      ]);
    });

    it('should give an entry for a row without referenced cells, so that the position of each row stays', async() => {
      const { referencedValues } = await mappingSourceResolver.resolveRecords({
        data: Readable.from([ 'id,city\n1,\n2,Ghent\n' ]),
        references: [ 'city' ],
        context,
      });
      await expect(referencedValues.toArray()).resolves.toEqual([{}, { city: [ DF.literal('Ghent') ]}]);
    });

    it.each([
      [ 45, { type: 'estimate', value: 5 }],
      [ 0, { type: 'exact', value: 0 }],
    ])('should determine the number of records from a data size of %s', async(dataSize, expectedRecordCount) => {
      const { recordCount } = await mappingSourceResolver.resolveRecords({
        data: Readable.from([ 'id\n1\n' ]),
        dataSize,
        references: [],
        context,
      });
      expect(recordCount).toEqual(expectedRecordCount);
    });

    it('should emit an error on a reference to an unknown column', async() => {
      const { referencedValues } = await mappingSourceResolver.resolveRecords({
        data: Readable.from([ 'id,name\n1,Alice\n' ]),
        references: [ 'id', 'unknown' ],
        context,
      });
      await expect(referencedValues.toArray()).rejects
        .toThrow(`The CSV data has no column 'unknown', only 'id', 'name'`);
    });

    it('should emit an error on invalid CSV', async() => {
      const { referencedValues } = await mappingSourceResolver.resolveRecords({
        data: Readable.from([ 'id,name\n1,Alice,Ghent\n' ]),
        references: [ 'id' ],
        context,
      });
      await expect(referencedValues.toArray()).rejects.toThrow('Invalid Record Length');
    });

    it('should emit an error of the data stream', async() => {
      const data = new Readable({ read() {
        this.destroy(new Error('data stream error'));
      } });
      const { referencedValues } = await mappingSourceResolver.resolveRecords({
        data,
        references: [ 'id' ],
        context,
      });
      await expect(referencedValues.toArray()).rejects.toThrow('data stream error');
    });
  });

  describe('openRecords', () => {
    it('should evaluate the references of several operations on the same records', async() => {
      const reader = await mappingSourceResolver
        .openRecords({ data: Readable.from([ 'id,name,age\n1,Alice,30\n2,,40\n' ]), dataSize: 20, context });
      expect(reader.recordCount).toEqual({ type: 'estimate', value: 2 });
      const records = await reader.start([ 'id', 'name' ]).toArray();
      const id = reader.createEvaluator([ 'id' ]);
      expect(records.map(id.evaluate)).toEqual([{ id: [ DF.literal('1') ]}, { id: [ DF.literal('2') ]}]);
      expect(id.finish).not.toThrow();
      expect(records.map(reader.createEvaluator([ 'name' ]).evaluate)).toEqual([{ name: [ DF.literal('Alice') ]}, {}]);
    });

    it('should only fail the operation that references an unknown column, also without records', async() => {
      const reader = await mappingSourceResolver.openRecords({ data: Readable.from([ 'id\n' ]), context });
      await expect(reader.start([ 'id', 'unknown' ]).toArray()).resolves.toEqual([]);
      expect(reader.createEvaluator([ 'id' ]).finish).not.toThrow();
      expect(reader.createEvaluator([ 'unknown' ]).finish).toThrow(`The CSV data has no column 'unknown', only 'id'`);
    });

    it('should accept data without header row', async() => {
      const reader = await mappingSourceResolver.openRecords({ data: Readable.from([]), context });
      await expect(reader.start([ 'id' ]).toArray()).resolves.toEqual([]);
      expect(reader.createEvaluator([ 'id' ]).finish).not.toThrow();
    });

    it('should close data that is not read', async() => {
      const data = Readable.from([ 'id\n1\n' ]);
      (await mappingSourceResolver.openRecords({ data, context })).close();
      expect(data.destroyed).toBe(true);
      const undestroyable = Object.assign(Readable.from([]), { destroy: undefined });
      const reader = await mappingSourceResolver.openRecords({ data: <any> undestroyable, context });
      expect(() => reader.close()).not.toThrow();
    });
  });
});
