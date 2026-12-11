import type { IActionResolveMappingSource, IMappingSourceData } from '@comunica/bus-resolve-mapping-source';
import { ActorResolveMappingSource } from '@comunica/bus-resolve-mapping-source';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import { RmlAlgebra } from '@comunica/utils-mapping';
import { DataFactory } from 'rdf-data-factory';
import { Readable } from 'readable-stream';
import { ActorResolveMappingSourceCsv } from '../lib/ActorResolveMappingSourceCsv';
import '@comunica/utils-jest';

const DF = new DataFactory();

/**
 * Create the action of a document with the given data.
 * @param action The action, with the data and its size instead of the source.
 * @param action.data The data of the document.
 * @param action.dataSize The size of the data, if it is known.
 * @return The action, with the data as that of a document.
 */
function documentAction(
  { data, dataSize, ...action }: Omit<IActionResolveMappingSource, 'sourceType' | 'sourceUrl' | 'fetchData'> &
    IMappingSourceData,
): IActionResolveMappingSource {
  return {
    ...action,
    sourceType: RmlAlgebra.SourceTypes.DOCUMENT,
    sourceUrl: 'data',
    fetchData: async() => ({ data, dataSize }),
  };
}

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
      await expect(actor.test(documentAction({
        referenceFormulation: 'http://w3id.org/rml/CSV',
        data: Readable.from([ '' ]),
        references: [],
        context,
      }))).resolves.toPassTestVoid();
    });

    it('should fail on another reference formulation', async() => {
      await expect(actor.test(documentAction({
        referenceFormulation: 'http://w3id.org/rml/JSONPath',
        data: Readable.from([ '' ]),
        references: [],
        context,
      }))).resolves.toFailTest('actor only supports the reference formulations http://w3id.org/rml/CSV');
    });
  });

  describe('run', () => {
    it('should give the referenced cells of each row', async() => {
      const { referencedValues, estimatedRecordCount } = await actor.run(documentAction({
        referenceFormulation: 'http://w3id.org/rml/CSV',
        data: Readable.from([ 'id,name,city\n1,"Alice, PhD",Ghent\n\n2,Bob,\n' ]),
        references: [ 'id', 'city' ],
        context,
      }));
      expect(estimatedRecordCount).toBeUndefined();
      await expect(referencedValues.toArray()).resolves.toEqual([
        { id: [ DF.literal('1') ], city: [ DF.literal('Ghent') ]},
        { id: [ DF.literal('2') ]},
      ]);
    });

    it('should give an entry for a row without referenced cells, so that the position of each row stays', async() => {
      const { referencedValues } = await actor.run(documentAction({
        referenceFormulation: 'http://w3id.org/rml/CSV',
        data: Readable.from([ 'id,city\n1,\n2,Ghent\n' ]),
        references: [ 'city' ],
        context,
      }));
      await expect(referencedValues.toArray()).resolves.toEqual([{}, { city: [ DF.literal('Ghent') ]}]);
    });

    it('should estimate the number of records from the size of the data', async() => {
      const { estimatedRecordCount } = await actor.run(documentAction({
        referenceFormulation: 'http://w3id.org/rml/CSV',
        data: Readable.from([ 'id\n1\n' ]),
        dataSize: 45,
        references: [],
        context,
      }));
      expect(estimatedRecordCount).toBe(5);
    });

    it('should emit an error on a reference to an unknown column', async() => {
      const { referencedValues } = await actor.run(documentAction({
        referenceFormulation: 'http://w3id.org/rml/CSV',
        data: Readable.from([ 'id,name\n1,Alice\n' ]),
        references: [ 'id', 'unknown' ],
        context,
      }));
      await expect(referencedValues.toArray()).rejects
        .toThrow(`The CSV data has no column 'unknown', only 'id', 'name'`);
    });

    it('should emit an error on invalid CSV', async() => {
      const { referencedValues } = await actor.run(documentAction({
        referenceFormulation: 'http://w3id.org/rml/CSV',
        data: Readable.from([ 'id,name\n1,Alice,Ghent\n' ]),
        references: [ 'id' ],
        context,
      }));
      await expect(referencedValues.toArray()).rejects.toThrow('Invalid Record Length');
    });

    it('should emit an error of the data stream', async() => {
      const data = new Readable({ read() {
        this.destroy(new Error('data stream error'));
      } });
      const { referencedValues } = await actor.run(documentAction({
        referenceFormulation: 'http://w3id.org/rml/CSV',
        data,
        references: [ 'id' ],
        context,
      }));
      await expect(referencedValues.toArray()).rejects.toThrow('data stream error');
    });
  });
});
