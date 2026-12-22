import { ActionContext } from '@comunica/core';
import type { Bindings, IActionContext, IQuerySource, MetadataBindings } from '@comunica/types';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import { getMetadataBindings, MetadataValidationState } from '@comunica/utils-metadata';
import { ArrayIterator } from 'asynciterator';
import { DataFactory } from 'rdf-data-factory';
import { QuerySourceUnordered } from '../lib/QuerySourceUnordered';
import '@comunica/utils-jest';

const DF = new DataFactory();
const variable = DF.variable('x');
const solution = new BindingsFactory(DF).bindings([[ variable, DF.namedNode('ex:x') ]]);

describe('QuerySourceUnordered', () => {
  const operation = new AlgebraFactory(DF).createNop();
  const context: IActionContext = new ActionContext();
  const metadata: MetadataBindings = {
    state: new MetadataValidationState(),
    cardinality: { type: 'exact', value: 1 },
    variables: [{ variable, canBeUndef: false }],
    termOrder: [{ term: variable, direction: 'asc' }],
    canSeek: true,
  };
  let inner: jest.Mocked<Pick<
    IQuerySource,
    'referenceValue' | 'getFilterFactor' | 'getSelectorShape' | 'queryBindings' | 'queryBindingsSynchronous'
  >>;
  let source: QuerySourceUnordered;

  beforeEach(() => {
    inner = {
      referenceValue: 'store',
      getFilterFactor: jest.fn().mockResolvedValue(1),
      getSelectorShape: jest.fn().mockResolvedValue('shape'),
      queryBindings: jest.fn().mockImplementation(() => {
        const bindingsStream = new ArrayIterator<Bindings>([ solution ], { autoStart: false });
        bindingsStream.setProperty('metadata', metadata);
        return bindingsStream;
      }),
      queryBindingsSynchronous: jest.fn().mockReturnValue([ solution ]),
    };
    source = new QuerySourceUnordered(<IQuerySource> <unknown> { ...inner, toString: () => 'Store' });
  });

  it('should answer as the source does', async() => {
    expect(source.referenceValue).toBe('store');
    expect(source.toString()).toBe('Store');
    await expect(source.getFilterFactor(context)).resolves.toBe(1);
    await expect(source.getSelectorShape(context)).resolves.toBe('shape');
    await expect(source.queryBindings(operation, context)).toEqualBindingsStream([ solution ]);
    expect(source.queryBindingsSynchronous(operation, context)).toEqual([ solution ]);
    expect(inner.queryBindings).toHaveBeenCalledWith(operation, context);
  });

  it('should not require a source that answers synchronously', () => {
    source = new QuerySourceUnordered(<IQuerySource> <unknown> { ...inner, queryBindingsSynchronous: undefined });
    expect(source.queryBindingsSynchronous(operation, context)).toBeUndefined();
  });

  it('should leave the order out of the metadata', async() => {
    await expect(getMetadataBindings(source.queryBindings(operation, context))()).resolves
      .toEqual({ ...metadata, termOrder: undefined, canSeek: undefined });
  });

  it('should emit an error of the source', async() => {
    inner.queryBindings.mockImplementation(() => {
      const bindingsStream = new ArrayIterator<Bindings>([ solution ], { autoStart: false });
      setImmediate(() => bindingsStream.destroy(new Error('Broken store')));
      return bindingsStream;
    });
    source = new QuerySourceUnordered(<IQuerySource> <unknown> inner);
    const bindingsStream = source.queryBindings(operation, context);
    await expect(new Promise((_, reject) => bindingsStream.on('error', reject))).rejects.toThrow('Broken store');
  });
});
