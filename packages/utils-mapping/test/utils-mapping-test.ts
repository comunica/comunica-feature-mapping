import { ActionContext } from '@comunica/core';
import type { Bindings, BindingsStream, MetadataBindings } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { algebraUtils, AlgebraFactory } from '@comunica/utils-algebra';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import { getMetadataBindings, MetadataValidationState } from '@comunica/utils-metadata';
import { getOperationSource } from '@comunica/utils-query-operation';
import { ArrayIterator } from 'asynciterator';
import { DataFactory } from 'rdf-data-factory';
import {
  createUnusedVariableFactory,
  FUNCTION_INTERNAL_BLANK_NODE,
  FUNCTION_MAPPING_TO_IRI,
  isQuerySourceView,
  KeysQueryParseMapping,
  mapOperationVariables,
  MappingAlgebraFactory,
  TypesMapping,
  wrapPromisedBindingsStream,
} from '../lib';

const DF = new DataFactory();
const RAF = new MappingAlgebraFactory();

describe('utils-mapping', () => {
  describe('MappingAlgebraFactory', () => {
    const logicalSource = { source: <any> 'logical source' };

    it('should create a mapping source that is assigned to its logical source', () => {
      const references = [{ variable: DF.variable('v'), reference: 'r' }];
      const source = RAF.createMappingSource(logicalSource, references, '$.items[*]');
      expect(source).toMatchObject({ type: TypesMapping.MAPPING_SOURCE, iterator: '$.items[*]', references });
      expect(getOperationSource(source)).toBe(logicalSource);
    });

    it('should create a mapping source without an iterator', () => {
      const source = RAF.createMappingSource(logicalSource, []);
      expect(source.iterator).toBeUndefined();
      expect(source.references).toEqual([]);
    });

    it('should be copied by the algebra transformer of Comunica without breaking its terms or metadata', () => {
      const AF = new AlgebraFactory(DF);
      const variable = DF.variable('v');
      const source = RAF.createMappingSource(logicalSource, [{ variable, reference: 'r' }]);

      const copy = <any> algebraUtils.mapOperation(AF.createJoin([ source, source ]), {});
      expect(copy.input[0]).not.toBe(source);
      expect(copy.input[0].type).toBe(TypesMapping.MAPPING_SOURCE);
      expect(copy.input[0].references[0].reference).toBe('r');
      expect(copy.input[0].references[0].variable.equals(variable)).toBe(true);
      expect(getOperationSource(copy.input[0])).toBe(logicalSource);
    });
  });

  describe('isQuerySourceView', () => {
    it('should only accept the query sources that unfold patterns', () => {
      expect(isQuerySourceView(<any> { unfoldPattern: jest.fn() })).toBe(true);
      expect(isQuerySourceView(<any> { queryBindings: jest.fn() })).toBe(false);
    });
  });

  describe('createUnusedVariableFactory', () => {
    it('should skip the variables of an operation, also those that are not in scope', () => {
      const AF = new AlgebraFactory(DF);
      const operation: Algebra.Operation = AF.createProject(AF.createFilter(
        AF.createBgp([ AF.createPattern(DF.variable('view0'), DF.namedNode('ex:p'), DF.literal('o')) ]),
        AF.createOperatorExpression('bound', [ AF.createTermExpression(DF.variable('view2')) ]),
      ), [ DF.variable('view1') ]);
      // Metadata often holds sources, which have cyclic references and must not be traversed
      const cyclicMetadata: Record<string, unknown> = { variable: DF.variable('view3') };
      cyclicMetadata.self = cyclicMetadata;
      operation.metadata = cyclicMetadata;

      const createVariable = createUnusedVariableFactory(operation, DF);
      expect(createVariable()).toEqual(DF.variable('view3'));
      expect(createVariable()).toEqual(DF.variable('view4'));
    });
  });

  describe('mapOperationVariables', () => {
    it('should replace the variables of a copy, which shares the metadata and the other terms', () => {
      const logicalSource = { source: <any> 'logical source' };
      const AF = new AlgebraFactory(DF);
      const iri = DF.namedNode('ex:iri');
      const operation = AF.createExtend(
        AF.createJoin([
          RAF.createMappingSource(logicalSource, [{ variable: DF.variable('a'), reference: 'r' }]),
          AF.createPattern(DF.variable('a'), iri, DF.quad(DF.variable('c'), iri, iri)),
        ]),
        DF.variable('b'),
        AF.createOperatorExpression('concat', [ DF.variable('a'), iri ].map(term => AF.createTermExpression(term))),
      );

      const copy = <any> mapOperationVariables(operation, variable => DF.variable(`${variable.value}2`));
      expect(copy).toMatchObject({
        variable: DF.variable('b2'),
        input: { input: [
          { iterator: undefined, references: [{ variable: DF.variable('a2'), reference: 'r' }]},
          { type: 'pattern', subject: DF.variable('a2'), object: { subject: DF.variable('c2') }},
        ]},
        expression: { args: [{ term: DF.variable('a2') }, { term: iri }]},
      });
      expect(copy.expression.args[1].term).toBe(iri);
      const expectedPattern = AF.createPattern(DF.variable('a2'), iri, DF.quad(DF.variable('c2'), iri, iri));
      expect(copy.input.input[1].equals(expectedPattern)).toBe(true);
      expect(getOperationSource(copy.input.input[0])).toBe(logicalSource);
      expect(operation.variable).toEqual(DF.variable('b'));
    });
  });

  describe('wrapPromisedBindingsStream', () => {
    const variables = [ DF.variable('v') ];
    const metadata: MetadataBindings = {
      state: new MetadataValidationState(),
      cardinality: { type: 'exact', value: 1 },
      variables: [{ variable: variables[0], canBeUndef: false }],
    };
    const bindings = new BindingsFactory(DF).bindings([[ variables[0], DF.literal('value') ]]);
    const createPreparedBindingsStream = (): BindingsStream =>
      new ArrayIterator<Bindings>([ bindings ], { autoStart: false });

    it('should give the bindings and metadata once they are prepared', async() => {
      const output = Promise.resolve({ bindingsStream: createPreparedBindingsStream(), metadata });
      const bindingsStream = wrapPromisedBindingsStream(output, variables);
      await expect(getMetadataBindings(bindingsStream)()).resolves.toBe(metadata);
      await expect(bindingsStream.toArray()).resolves.toEqual([ bindings ]);
    });

    it('should fail when it is read, after giving metadata, if the bindings can not be prepared', async() => {
      const bindingsStream = wrapPromisedBindingsStream(Promise.reject(new Error('no data')), variables);
      await expect(getMetadataBindings(bindingsStream)()).resolves.toMatchObject({
        cardinality: { type: 'estimate', value: Number.POSITIVE_INFINITY },
        variables: [{ variable: variables[0], canBeUndef: true }],
      });
      await expect(bindingsStream.toArray()).rejects.toThrow('no data');
    });

    it('should close the bindings that are prepared after it is closed', async() => {
      const prepared = createPreparedBindingsStream();
      wrapPromisedBindingsStream(Promise.resolve({ bindingsStream: prepared, metadata }), variables).destroy();
      await new Promise(setImmediate);
      expect(prepared.done).toBe(true);
    });
  });

  describe('KeysQueryParseMapping', () => {
    it('should define the mapping directory key', () => {
      const context = new ActionContext({ [KeysQueryParseMapping.mappingDirectory.name]: 'file:///mappings/' });
      expect(context.get(KeysQueryParseMapping.mappingDirectory)).toBe('file:///mappings/');
      expect(KeysQueryParseMapping.mappingDirectory.name).toBe('@comunica/actor-query-parse-rml:mappingDirectory');
    });
  });

  describe('function names', () => {
    it('should be unique internal IRIs', () => {
      const names = [ FUNCTION_INTERNAL_BLANK_NODE, FUNCTION_MAPPING_TO_IRI ];
      expect(new Set(names).size).toBe(2);
      expect(names.every(name => name.startsWith('internal://'))).toBe(true);
    });
  });
});
