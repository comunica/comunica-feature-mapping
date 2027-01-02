import { QuerySourceRdfJs } from '@comunica/actor-query-source-identify-rdfjs';
import { ActionContext } from '@comunica/core';
import type { IQuerySource } from '@comunica/types';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import { getMetadataBindings } from '@comunica/utils-metadata';
import { DataFactory } from 'rdf-data-factory';
import { RdfStore } from 'rdf-stores';
import { QuerySourceMaterializedView } from '../lib/QuerySourceMaterializedView';
import '@comunica/utils-jest';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
const BF = new BindingsFactory(DF);
const [ varS, varO ] = [ 's', 'o' ].map(name => DF.variable(name));
const [ a, node ] = [ 'ex:a', 'ex:node' ].map(iri => DF.namedNode(iri));
const pattern = AF.createPattern(varS, a, varO);
const solution = BF.bindings([[ varS, node ], [ varO, node ]]);

describe('QuerySourceMaterializedView', () => {
  const context = new ActionContext();
  let store: IQuerySource;
  let loadStore: jest.Mock<Promise<void>, []>;
  let source: QuerySourceMaterializedView;

  beforeEach(() => {
    const rdfStore = RdfStore.createOrdered();
    store = new QuerySourceRdfJs(rdfStore, DF, BF);
    loadStore = jest.fn(async() => {
      await new Promise(setImmediate);
      rdfStore.addQuad(DF.quad(node, a, node));
    });
    source = new QuerySourceMaterializedView('view', store, loadStore);
  });

  it('should tell what it supports without loading any quads', async() => {
    await expect(source.getSelectorShape(context)).resolves.toEqual(await store.getSelectorShape(context));
    await expect(source.getFilterFactor(context)).resolves.toBe(await store.getFilterFactor(context));
    expect(source.toString()).toBe('QuerySourceMaterializedView(view)');
    expect(source.queryBindingsSynchronous(pattern, context)).toBeUndefined();
    expect(loadStore).not.toHaveBeenCalled();
  });

  it('should load the quads once, for the first operations that read them', async() => {
    const bindingsStreams = [ source.queryBindings(pattern, context), source.queryBindings(pattern, context) ];
    for (const bindingsStream of bindingsStreams) {
      await expect(getMetadataBindings(bindingsStream)()).resolves.toMatchObject({
        cardinality: { type: 'exact', value: 1 },
        variables: [{ variable: varS, canBeUndef: false }, { variable: varO, canBeUndef: false }],
      });
      await expect(bindingsStream).toEqualBindingsStream([ solution ]);
    }
    expect(loadStore).toHaveBeenCalledTimes(1);
  });

  it('should read the store directly once the quads are loaded', async() => {
    await source.queryBindings(pattern, context).toArray();
    const queryBindings = jest.spyOn(store, 'queryBindings');
    const options = {};
    const bindingsStream = source.queryBindings(pattern, context, options);
    expect(queryBindings).toHaveBeenCalledWith(pattern, context, options);
    expect(bindingsStream).toBe(queryBindings.mock.results[0].value);
    expect(source.queryBindingsSynchronous(pattern, context)).toEqualBindingsArray([ solution ]);

    store.queryBindingsSynchronous = undefined;
    expect(source.queryBindingsSynchronous(pattern, context)).toBeUndefined();
  });

  it('should fail every operation if the quads can not be loaded', async() => {
    loadStore.mockRejectedValue(new Error('No data'));
    for (let read = 0; read < 2; read++) {
      await expect(source.queryBindings(pattern, context).toArray()).rejects.toThrow('No data');
    }
    expect(loadStore).toHaveBeenCalledTimes(1);
  });
});
