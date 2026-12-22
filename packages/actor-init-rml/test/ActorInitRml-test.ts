import { ActorInit } from '@comunica/bus-init';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, ActionContextKey, Bus } from '@comunica/core';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { KeysQueryParseMapping } from '@comunica/utils-mapping';
import { ArrayIterator } from 'asynciterator';
import { DataFactory } from 'rdf-data-factory';
import { ActorInitRml, RmlEngineBase } from '../lib';
import '@comunica/utils-jest';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
const quad = DF.quad(DF.namedNode('ex:s'), DF.namedNode('ex:p'), DF.namedNode('ex:o'));

describe('ActorInitRml', () => {
  let actor: ActorInitRml;
  let mediatorQueryParse: any;
  let mediatorOptimizeQueryOperation: any;
  let mediatorQueryOperation: any;

  beforeEach(() => {
    mediatorQueryParse = { mediate: jest.fn(async() => ({ operation: 'operation' })) };
    mediatorOptimizeQueryOperation = {
      mediate: jest.fn(async({ context }) => ({ operation: 'optimized', context })),
    };
    mediatorQueryOperation = {
      mediate: jest.fn(async() => ({ type: 'quads', quadStream: new ArrayIterator([ quad ], { autoStart: false }) })),
    };
    const bus: any = new Bus({ name: 'bus' });
    actor = new ActorInitRml({
      name: 'actor',
      bus,
      mediatorQueryParse,
      mediatorOptimizeQueryOperation,
      mediatorQueryOperation,
    });
  });

  it('should be an ActorInit', () => {
    expect(actor).toBeInstanceOf(ActorInit);
  });

  it('should test', async() => {
    await expect(actor.test(<any> {})).resolves.toPassTestVoid();
  });

  it('should not run', async() => {
    await expect(actor.run(<any> {})).rejects
      .toThrow('ActorInitRml#run is not supported, use an RmlEngineBase instead.');
  });

  describe('RmlEngineBase', () => {
    let engine: RmlEngineBase;

    beforeEach(() => {
      engine = new RmlEngineBase(actor);
    });

    it('should materialize a mapping', async() => {
      const quads = await engine.materialize('mapping');
      await expect(quads.toArray()).resolves.toEqual([ quad ]);

      const { context, ...parseAction } = mediatorQueryParse.mediate.mock.calls[0][0];
      expect(parseAction).toEqual({
        query: 'mapping',
        queryFormat: { language: 'rml', version: '1.0' },
      });
      expect(context.get(KeysInitQuery.dataFactory)).toBeInstanceOf(DataFactory);
      expect(context.get(KeysInitQuery.queryTimestamp)).toBeInstanceOf(Date);
      expect(context.get(KeysInitQuery.functionArgumentsCache)).toEqual({});
      expect(context.has(KeysInitQuery.baseIRI)).toBe(false);
      expect(context.has(KeysQueryParseMapping.mappingDirectory)).toBe(false);
      expect(context.has(KeysQueryParseMapping.mappingMediaType)).toBe(false);
      expect(mediatorOptimizeQueryOperation.mediate).toHaveBeenCalledWith({ operation: 'operation', context });
      expect(mediatorQueryOperation.mediate)
        .toHaveBeenCalledWith({ operation: 'optimized', context: context.set(KeysInitQuery.query, 'optimized') });
    });

    it('should evaluate each materialization in a query execution of its own', async() => {
      const context = new ActionContext().set(KeysInitQuery.queryExecutionScope, {});
      await engine.materialize('mapping', { context });
      await engine.materialize('mapping', { context });
      const scopes = mediatorQueryOperation.mediate.mock.calls
        .map(([ action ]: [any]) => action.context.get(KeysInitQuery.queryExecutionScope));
      expect(scopes).toEqual([{}, {}]);
      expect(scopes[0]).not.toBe(scopes[1]);
    });

    it('should pass the options through the context', async() => {
      const key = new ActionContextKey<string>('key');
      await engine.materialize('mapping', {
        baseIRI: 'http://example.org/',
        mappingDirectory: 'file:///mappings/',
        mappingMediaType: 'application/ld+json',
        context: new ActionContext().set(key, 'value').set(KeysInitQuery.dataFactory, DF),
      });

      const { context } = mediatorQueryParse.mediate.mock.calls[0][0];
      expect(context.get(KeysInitQuery.baseIRI)).toBe('http://example.org/');
      expect(context.get(KeysQueryParseMapping.mappingDirectory)).toBe('file:///mappings/');
      expect(context.get(KeysQueryParseMapping.mappingMediaType)).toBe('application/ld+json');
      expect(context.get(key)).toBe('value');
      expect(context.get(KeysInitQuery.dataFactory)).toBe(DF);
    });

    it('should evaluate the DISTINCT of the optimized operation, unless duplicates are allowed', async() => {
      const distinct = AF.createDistinct(AF.createConstruct(AF.createValues([], [{}]), []));
      mediatorOptimizeQueryOperation.mediate.mockResolvedValue({ operation: distinct, context: new ActionContext() });

      await engine.materialize('mapping');
      expect(mediatorQueryOperation.mediate.mock.calls[0][0].operation).toBe(distinct);
      await engine.materialize('mapping', { allowDuplicates: true });
      expect(mediatorQueryOperation.mediate.mock.calls[1][0].operation).toBe(distinct.input);
    });

    it('should evaluate an optimized operation without DISTINCT as is if duplicates are allowed', async() => {
      await engine.materialize('mapping', { allowDuplicates: true });
      expect(mediatorQueryOperation.mediate.mock.calls[0][0].operation).toBe('optimized');
    });

    it('should explain the optimized constructs of a mapping', async() => {
      const pattern = AF.createPattern(DF.namedNode('ex:s'), DF.namedNode('ex:p'), DF.namedNode('ex:o'));
      const constructs = [
        AF.createConstruct(AF.createValues([], [{}]), [ pattern ]),
        AF.createConstruct(AF.createUnion([]), [ pattern ]),
      ];
      mediatorOptimizeQueryOperation.mediate.mockResolvedValueOnce({
        operation: AF.createDistinct(AF.createUnion(constructs)),
        context: new ActionContext(),
      });
      await expect(engine.explainConstructs('mapping')).resolves.toEqual(constructs);

      const { context } = mediatorQueryParse.mediate.mock.calls[0][0];
      expect(mediatorOptimizeQueryOperation.mediate).toHaveBeenCalledWith({ operation: 'operation', context });
      expect(mediatorQueryOperation.mediate).not.toHaveBeenCalled();
    });
  });
});
