import type { IMappingSourceRecords, MappingReferencedValues } from '@comunica/bus-resolve-mapping-source';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import type { MappingSource } from '@comunica/utils-mapping';
import { MappingAlgebraFactory } from '@comunica/utils-mapping';
import { ArrayIterator } from 'asynciterator';
import { DataFactory } from 'rdf-data-factory';
import { SharedRecords } from '../lib/SharedRecords';

const DF = new DataFactory();
const AF = new AlgebraFactory();
const MAF = new MappingAlgebraFactory();

describe('SharedRecords', () => {
  let sharedRecords: SharedRecords;
  let readRecords: jest.Mock<Promise<IMappingSourceRecords>, [string[]]>;

  beforeEach(() => {
    sharedRecords = new SharedRecords();
    readRecords = jest.fn(async(references: string[]): Promise<IMappingSourceRecords> => ({
      referencedValues: new ArrayIterator<MappingReferencedValues>([ Object.fromEntries(references
        .map(reference => [ reference, [ DF.literal(reference) ]])) ], { autoStart: false }),
      recordCount: { type: 'exact', value: 1 },
    }));
  });

  const createSource = (reference: string, iterator?: string, sourceContext?: IActionContext): MappingSource => ({
    ...<MappingSource> MAF.createMappingSource(
      { sourceUrl: 'data', referenceFormulation: 'ex:rf', iterator },
      [{ variable: DF.variable(reference), reference }],
    ),
    metadata: { sourceContext },
  });
  const createContext = (query: Algebra.Operation): IActionContext => new ActionContext()
    .set(KeysInitQuery.queryExecutionScope, {})
    .set(KeysInitQuery.query, query);
  const getReferences = async(mappingSource: MappingSource, context: IActionContext): Promise<string[]> => {
    const { referencedValues, recordCount } = await sharedRecords.getRecords(mappingSource, context, readRecords);
    expect(recordCount).toEqual({ type: 'exact', value: 1 });
    return Object.keys((await referencedValues.toArray())[0]);
  };

  it('should read the references of all operations of a query at once', async() => {
    const [ id, name ] = [ createSource('id'), createSource('name') ];
    const context = createContext(AF.createUnion([ id, name ]));
    await expect(getReferences(id, context)).resolves.toEqual([ 'id', 'name' ]);
    await expect(getReferences(name, context)).resolves.toEqual([ 'id', 'name' ]);
    expect(readRecords).toHaveBeenCalledTimes(1);
  });

  it('should read again for each query, iterator and source context', async() => {
    const sources = [
      createSource('id'),
      createSource('id', 'other'),
      createSource('id', undefined, new ActionContext()),
    ];
    const query = AF.createUnion(sources);
    const context = createContext(query);
    for (const source of sources) {
      await getReferences(source, context);
    }
    await getReferences(sources[0], createContext(query));
    expect(readRecords).toHaveBeenCalledTimes(4);
  });

  it('should read again for an operation that is evaluated more often than planned', async() => {
    const id = createSource('id');
    const context = createContext(id);
    await getReferences(id, context);
    await getReferences(id, context);
    expect(readRecords).toHaveBeenCalledTimes(2);
  });

  it('should keep the records for the operations that a property path creates, by their references', async() => {
    const [ id, name ] = [ createSource('id'), createSource('name') ];
    const context = createContext(AF.createPath(
      DF.variable('subject'),
      AF.createOneOrMorePath(AF.createLink(DF.namedNode('predicate'))),
      DF.variable('object'),
    ));
    for (const source of [ id, name, id, name ]) {
      await getReferences(source, context);
    }
    expect(readRecords.mock.calls).toEqual([[[ 'id' ]], [[ 'name' ]]]);
  });

  it('should only keep the records that an EXISTS reads, which is evaluated for each solution', async() => {
    const [ id, name, other ] = [ createSource('id'), createSource('name'), createSource('id', 'other') ];
    const context = createContext(AF.createFilter(
      AF.createUnion([ id, other ]),
      AF.createExistenceExpression(false, name),
    ));
    for (const source of [ id, name, name, name ]) {
      await getReferences(source, context);
    }
    expect(readRecords).toHaveBeenCalledTimes(1);

    await getReferences(other, context);
    await getReferences(other, context);
    expect(readRecords).toHaveBeenCalledTimes(3);
  });

  it('should fail for every operation if the records can not be read', async() => {
    readRecords.mockRejectedValue(new Error('No data'));
    const [ id, name ] = [ createSource('id'), createSource('name') ];
    const context = createContext(AF.createUnion([ id, name ]));
    await expect(sharedRecords.getRecords(id, context, readRecords)).rejects.toThrow('No data');
    await expect(sharedRecords.getRecords(name, context, readRecords)).rejects.toThrow('No data');
    expect(readRecords).toHaveBeenCalledTimes(1);
  });
});
