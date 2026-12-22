import type { IMappingSourceRecords, MappingReferencedValues } from '@comunica/bus-resolve-mapping-source';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import type { IQuerySourceView, MappingSource } from '@comunica/utils-mapping';
import { MappingAlgebraFactory } from '@comunica/utils-mapping';
import { assignOperationSource } from '@comunica/utils-query-operation';
import { ArrayIterator } from 'asynciterator';
import { DataFactory } from 'rdf-data-factory';
import { SharedRecords } from '../lib/SharedRecords';

const DF = new DataFactory();
const AF = new AlgebraFactory();
const MAF = new MappingAlgebraFactory();
function createPath(source: Partial<IQuerySourceView>): Algebra.Path {
  return AF.createPath(
    DF.variable('subject'),
    AF.createOneOrMorePath(
      assignOperationSource(AF.createLink(DF.namedNode('predicate')), { source: <IQuerySourceView> source }),
    ),
    DF.variable('object'),
  );
}
const viewPath = createPath({ unfoldPattern: jest.fn() });
const storePath = createPath({ referenceValue: 'store' });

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

  it('should read again for an operation that is evaluated more often than planned, or not planned', async() => {
    const id = createSource('id');
    for (const query of [ id, AF.createUnion([]) ]) {
      readRecords.mockClear();
      const context = createContext(query);
      await getReferences(id, context);
      await getReferences(id, context);
      expect(readRecords).toHaveBeenCalledTimes(2);
    }
  });

  it('should not evaluate a query on the records that were read while it was optimized', async() => {
    const [ id, name ] = [ createSource('id'), createSource('name') ];
    const context = createContext(AF.createFilter(id, AF.createExistenceExpression(false, id)));
    await getReferences(id, context);
    await expect(getReferences(id, context.set(KeysInitQuery.query, AF.createUnion([ id, name ])))).resolves
      .toEqual([ 'id', 'name' ]);
    expect(readRecords).toHaveBeenCalledTimes(2);
  });

  it.each<[string, boolean, (sources: MappingSource[]) => Algebra.Operation]>([
    [ 'wait for each other in a union', true, sources =>
      AF.createDistinct(AF.createUnion(sources.map(source => AF.createProject(source, [])))) ],
    [ 'not wait for each other in a join', false, sources => AF.createUnion([ AF.createJoin(sources) ]) ],
    [ 'not wait for each other next to a path over a view', false, sources =>
      AF.createUnion([ ...sources, viewPath ]) ],
    [ 'wait for each other next to a path over a store', true, sources => AF.createUnion([ ...sources, storePath ]) ],
  ])('should let operations %s', async(_, isWaiting, createQuery) => {
    readRecords.mockImplementation(async() => ({
      referencedValues: new ArrayIterator(Array.from({ length: 2_000 }, () => ({})), { autoStart: false }),
    }));
    const sources = [ createSource('id'), createSource('name') ];
    const context = createContext(createQuery(sources));
    const [ first, second ] = await Promise.all(sources
      .map(source => sharedRecords.getRecords(source, context, readRecords)));
    let read = 0;
    const end = new Promise(resolve => first.referencedValues.on('end', resolve));
    first.referencedValues.on('data', () => read++);
    await new Promise(setImmediate);
    expect(read).toBe(isWaiting ? 1_000 : 2_000);
    await expect(second.referencedValues.toArray()).resolves.toHaveLength(2_000);
    await end;
    expect(read).toBe(2_000);
  });

  it('should keep the records for the operations that a property path creates, by their references', async() => {
    const [ id, name ] = [ createSource('id'), createSource('name') ];
    const context = createContext(viewPath);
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
