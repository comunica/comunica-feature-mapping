import type { IActorDereferenceOutput, MediatorDereference } from '@comunica/bus-dereference';
import type {
  IMappingSourceRecordReader,
  IMappingSourceResolver,
  MappingReferencedValues,
} from '@comunica/bus-resolve-mapping-source';
import { KeysHttp, KeysInitQuery } from '@comunica/context-entries';
import { ActionContext } from '@comunica/core';
import type { Bindings, BindingsStream, IActionContext } from '@comunica/types';
import { getMockMediatorMergeBindingsContext } from '@comunica/utils-jest';
import { MappingAlgebraFactory } from '@comunica/utils-mapping';
import type { AsyncIterator } from 'asynciterator';
import { ArrayIterator } from 'asynciterator';
import { DataFactory } from 'rdf-data-factory';
import { Readable } from 'readable-stream';
import { QuerySourceLogicalSource } from '../lib/QuerySourceLogicalSource';
import { SharedScans } from '../lib/SharedScan';

const DF = new DataFactory();
const RAF = new MappingAlgebraFactory();

describe('SharedScan', () => {
  let data: Readable;
  let records: Record<string, string>[];
  let sources: AsyncIterator<unknown>[];
  let started: string[][];
  let close: jest.Mock;
  let dereference: jest.Mock<Promise<IActorDereferenceOutput>, []>;
  let createEvaluator: IMappingSourceRecordReader['createEvaluator'];
  let openRecords: jest.Mock;
  let resolver: IMappingSourceResolver;
  let sharedScans: SharedScans;
  let context: IActionContext;

  beforeEach(() => {
    data = Readable.from([]);
    records = [ '1', '2', '3' ].map(id => ({ id, name: `name${id}` }));
    sources = [];
    started = [];
    close = jest.fn();
    dereference = jest.fn(async() =>
      ({ data, url: 'http://example.org/data', exists: true, requestTime: 0, status: 200 }));
    createEvaluator = references => ({
      evaluate: record => Object.fromEntries(references
        .map(reference => [ reference, [ DF.literal((<Record<string, string>> record)[reference]) ]])),
      finish: () => {
        // Nothing to check
      },
    });
    openRecords = jest.fn(async(): Promise<IMappingSourceRecordReader> => ({
      recordCount: { type: 'exact', value: records.length },
      start(references) {
        started.push(references);
        const source = new ArrayIterator<unknown>(records, { autoStart: false });
        sources.push(source);
        return source;
      },
      close,
      createEvaluator: references => createEvaluator(references),
    }));
    resolver = {
      getReferenceFacts: () => ({}),
      resolveRecords: () => Promise.reject(new Error('The records are not shared')),
      openRecords,
    };
    sharedScans = new SharedScans();
    context = new ActionContext()
      .set(KeysInitQuery.dataFactory, DF)
      .set(KeysInitQuery.queryExecutionScope, {});
  });

  /**
   * Evaluate a SOURCE operation on a source of its own, as each operation gets one.
   */
  function query(
    reference: string,
    options: { context?: IActionContext; iterator?: string; sourceContext?: IActionContext } = {},
  ): BindingsStream {
    const operation = RAF.createMappingSource(
      { sourceUrl: 'data', referenceFormulation: 'ex:rf', iterator: options.iterator },
      [{ variable: DF.variable(reference), reference }],
      DF.variable('record'),
    );
    return new QuerySourceLogicalSource(
      'data',
      resolver,
      <MediatorDereference> <unknown> { mediate: dereference },
      getMockMediatorMergeBindingsContext(),
      sharedScans,
    ).queryBindings(
      <any> { ...operation, metadata: { sourceContext: options.sourceContext }},
      options.context ?? context,
    );
  }

  /**
   * Give the data more records than the iterators between a scan and its consumer buffer.
   */
  function useManyRecords(): void {
    records = Array.from({ length: 100 }, (_, id) => ({ id: `${id}`, name: `name${id}` }));
  }

  /**
   * Read one solution.
   */
  function readOne(bindingsStream: BindingsStream): Promise<Bindings> {
    return new Promise((resolve, reject) => {
      bindingsStream.on('error', reject);
      const read = (): void => {
        const bindings = bindingsStream.read();
        if (bindings) {
          bindingsStream.removeListener('readable', read);
          resolve(bindings);
        }
      };
      bindingsStream.on('readable', read);
      read();
    });
  }

  const values = (bindings: Bindings[], reference: string): string[] => bindings
    .map(solution => `${solution.get('record')!.value}:${solution.get(reference)!.value}`);

  it('should read the data once, also if one reader is done before another one starts', async() => {
    const [ ids, names ] = [ query('id'), query('name') ];
    expect(values(await ids.toArray(), 'id')).toEqual([ '0:1', '1:2', '2:3' ]);
    expect(values(await names.toArray(), 'name')).toEqual([ '0:name1', '1:name2', '2:name3' ]);
    // A reader that is only created after the scan, as those of a property path
    expect(values(await query('name').toArray(), 'name')).toEqual([ '0:name1', '1:name2', '2:name3' ]);
    expect(dereference).toHaveBeenCalledTimes(1);
    expect(started).toEqual([[ 'id', 'name' ]]);
  });

  it('should read the data again for a reference that a started scan did not keep', async() => {
    await query('id').toArray();
    expect(values(await query('name').toArray(), 'name')).toEqual([ '0:name1', '1:name2', '2:name3' ]);
    expect(started).toEqual([[ 'id' ], [ 'name' ]]);
  });

  it('should not share between queries, iterators or source contexts, nor without a query execution', async() => {
    const unscoped = context.delete(KeysInitQuery.queryExecutionScope);
    await Promise.all([
      query('id'),
      query('id', { context: context.set(KeysInitQuery.queryExecutionScope, {}) }),
      query('id', { iterator: 'other' }),
      query('id', { sourceContext: new ActionContext().set(KeysHttp.auth, 'user:password') }),
      query('id', { context: unscoped }),
      query('id', { context: unscoped }),
    ].map(bindingsStream => expect(bindingsStream.toArray()).resolves.toHaveLength(3)));
    expect(dereference).toHaveBeenCalledTimes(6);
  });

  it('should give an error of the data to every reader, also to one that comes after it', async() => {
    useManyRecords();
    const [ first, second ] = [ query('id'), query('id') ];
    await readOne(first);
    // This reader has joined the scan, but has no bindings yet when the data breaks
    const joining = query('id');
    sources[0].destroy(new Error('Broken data'));
    await expect(first.toArray()).rejects.toThrow('Broken data');
    const late = query('id');
    await expect(second.toArray()).rejects.toThrow('Broken data');
    await expect(joining.toArray()).rejects.toThrow('Broken data');
    await expect(late.toArray()).rejects.toThrow('Broken data');
    expect(dereference).toHaveBeenCalledTimes(1);
  });

  it('should give an error of evaluating references only to the reader that has them', async() => {
    const evaluatorOf = createEvaluator;
    createEvaluator = references => references.includes('name') ?
        { ...evaluatorOf(references), evaluate: (): MappingReferencedValues => {
          throw new Error('Not a value');
        } } :
      evaluatorOf(references);
    const [ ids, names ] = [ query('id'), query('name') ];
    await expect(names.toArray()).rejects.toThrow('Not a value');
    await expect(ids.toArray()).resolves.toHaveLength(3);
  });

  it('should leave the scan if the references are invalid', async() => {
    createEvaluator = () => {
      throw new Error('Invalid reference');
    };
    await expect(query('id').toArray()).rejects.toThrow('Invalid reference');
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('should close the data once the last reader leaves, and read it again for a later one', async() => {
    useManyRecords();
    const [ first, second ] = [ query('id'), query('id') ];
    await readOne(first);
    await readOne(second);
    first.destroy();
    await new Promise(setImmediate);
    expect(sources[0].done).toBe(false);
    second.destroy();
    await new Promise(setImmediate);
    expect(sources[0].done).toBe(true);
    await expect(query('id').toArray()).resolves.toHaveLength(100);
    expect(dereference).toHaveBeenCalledTimes(2);
  });

  it('should close data that can not be opened, and fail every reader', async() => {
    openRecords.mockRejectedValue(new Error('Invalid iterator'));
    const readers = [ query('id'), query('id') ];
    for (const reader of readers) {
      await expect(reader.toArray()).rejects.toThrow('Invalid iterator');
    }
    expect(dereference).toHaveBeenCalledTimes(1);
    expect(data.destroyed).toBe(true);

    data = <any> Object.assign(Readable.from([]), { destroy: undefined });
    await expect(query('id').toArray()).rejects.toThrow('Invalid iterator');
  });

  it('should give nothing after its end', async() => {
    const { bindingsStream } = await (<any> new QuerySourceLogicalSource(
      'data',
      resolver,
      <MediatorDereference> <unknown> { mediate: dereference },
      getMockMediatorMergeBindingsContext(),
      sharedScans,
    )).readSharedBindings(
      RAF.createMappingSource({ sourceUrl: 'data', referenceFormulation: 'ex:rf' }, []),
      [],
      context,
    );
    await expect(bindingsStream.toArray()).resolves.toHaveLength(3);
    expect(bindingsStream.read()).toBeNull();
  });
});
