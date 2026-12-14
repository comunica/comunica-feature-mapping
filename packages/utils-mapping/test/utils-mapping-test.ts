import type { MediatorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import { ActionContext } from '@comunica/core';
import type {
  Bindings,
  BindingsStream,
  FragmentSelectorShape,
  IQuerySource,
  IQuerySourceWrapper,
  MetadataBindings,
} from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { algebraUtils, AlgebraFactory } from '@comunica/utils-algebra';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import { getMetadataBindings, MetadataValidationState } from '@comunica/utils-metadata';
import { assignOperationSource, getOperationSource } from '@comunica/utils-query-operation';
import type * as RDF from '@rdfjs/types';
import { ArrayIterator } from 'asynciterator';
import { DataFactory } from 'rdf-data-factory';
import {
  encodeForIri,
  encodeForUri,
  FUNCTION_INTERNAL_BLANK_NODE,
  FUNCTION_MAPPING_IRI_SAFE,
  FUNCTION_MAPPING_TO_IRI,
  getUnidentifiedLogicalSource,
  identifyLogicalSource,
  isQuerySourceLogicalSource,
  isQuerySourceUnidentifiedLogicalSource,
  mapMappingSources,
  isMappingSource,
  isQuerySourceLogicalSourceView,
  isQuerySourceView,
  KeysQueryParseMapping,
  mapOperationVariables,
  MappingAlgebraFactory,
  QuerySourceBindingsOnly,
  RmlAlgebra,
  TypesMapping,
  wrapPromisedBindingsStream,
} from '../lib';
import type {
  IQuerySourceLogicalSource,
  IQuerySourceLogicalSourceView,
  IQuerySourceUnidentifiedLogicalSource,
  IQuerySourceView,
  MappingSource,
} from '../lib';

const DF = new DataFactory();
const RAF = new MappingAlgebraFactory();

/**
 * Create a query source that is only described by its URL.
 * @param referenceValue The URL of the source.
 * @return The source.
 */
function createQuerySource(referenceValue: string): IQuerySource {
  const querySource: Pick<IQuerySource, 'referenceValue'> = { referenceValue };
  return <IQuerySource> querySource;
}

describe('utils-mapping', () => {
  const logicalSource = {
    sourceType: RmlAlgebra.SourceTypes.DOCUMENT,
    sourceUrl: 'data.csv',
    referenceFormulation: 'ex:CSV',
  };

  describe('MappingSource', () => {
    const querySource: IQuerySourceWrapper = { source: createQuerySource('data.csv') };

    it('should not be assigned to a query source by its factory', () => {
      expect(getOperationSource(RAF.createMappingSource(logicalSource, []))).toBeUndefined();
    });

    it('should be copied by the algebra transformer of Comunica without breaking its terms or metadata', () => {
      const AF = new AlgebraFactory(DF);
      const variable = DF.variable('v');
      const source = assignOperationSource(
        RAF.createMappingSource(logicalSource, [{ variable, reference: 'r' }]),
        querySource,
      );

      const copy = <Algebra.Join> algebraUtils.mapOperation(AF.createJoin([ source, source ]), {});
      const sourceCopy = <MappingSource> copy.input[0];
      expect(sourceCopy).not.toBe(source);
      expect(sourceCopy.type).toBe(TypesMapping.MAPPING_SOURCE);
      expect(sourceCopy.references[0].reference).toBe('r');
      expect(sourceCopy.references[0].variable.equals(variable)).toBe(true);
      expect(getOperationSource(sourceCopy)).toBe(querySource);
    });
  });

  describe('isMappingSource', () => {
    it('should only accept SOURCE operations', () => {
      expect(isMappingSource(RAF.createMappingSource(logicalSource, []))).toBe(true);
      expect(isMappingSource(RAF.createNop())).toBe(false);
      expect(isMappingSource(DF.variable('v'))).toBe(false);
    });
  });

  describe('mapMappingSources', () => {
    it('should replace the SOURCE operations within an operation, and keep the rest', () => {
      const source = RAF.createMappingSource(logicalSource, []);
      const pattern = RAF.createPattern(DF.variable('s'), DF.namedNode('ex:p'), DF.variable('o'));
      const operation = RAF.createJoin([ RAF.createProject(source, []), pattern ]);
      const mapped = mapMappingSources(operation, mappingSource => <MappingSource> { ...mappingSource, iterator: '$' });
      const replaced = <MappingSource> { ...source, iterator: '$' };
      expect(mapped).toEqual(RAF.createJoin([ RAF.createProject(replaced, []), pattern ]));
      // The operation itself is not changed, and its terms are not copied
      expect(source.iterator).toBeUndefined();
      expect((<typeof pattern> mapped.input[1]).predicate).toBe(pattern.predicate);
    });
  });

  describe('QuerySourceBindingsOnly', () => {
    /**
     * A source that only has the members that a subclass must implement.
     */
    class QuerySourceBindings extends QuerySourceBindingsOnly {
      public readonly referenceValue = 'data.csv';

      public async getFilterFactor(): Promise<number> {
        return 0;
      }

      public async getSelectorShape(): Promise<FragmentSelectorShape> {
        return { type: 'disjunction', children: []};
      }

      public queryBindings(): BindingsStream {
        return new ArrayIterator<Bindings>([], { autoStart: false });
      }

      public toString(): string {
        return 'QuerySourceBindings';
      }
    }

    it('should reject construct, ask and update operations', () => {
      const source = new QuerySourceBindings();
      expect(() => source.queryQuads()).toThrow('QuerySourceBindings does not support construct operations');
      expect(() => source.queryBoolean()).toThrow('QuerySourceBindings does not support ask operations');
      expect(() => source.queryVoid()).toThrow('QuerySourceBindings does not support update operations');
    });
  });

  describe('isQuerySourceView', () => {
    it('should only accept the query sources that unfold patterns', () => {
      const view: Pick<IQuerySourceView, 'unfoldPattern'> = { unfoldPattern: jest.fn() };
      const notAView: Pick<IQuerySource, 'referenceValue'> & { unfoldPattern: boolean } =
        { referenceValue: 'data.csv', unfoldPattern: true };
      expect(isQuerySourceView(<IQuerySourceView> view)).toBe(true);
      expect(isQuerySourceView(createQuerySource('data.csv'))).toBe(false);
      expect(isQuerySourceView(<IQuerySource> <Pick<IQuerySource, 'referenceValue'>> notAView)).toBe(false);
    });
  });

  describe('isQuerySourceLogicalSourceView', () => {
    it('should only accept the query sources that unfold SOURCE operations', () => {
      const view: Pick<IQuerySourceLogicalSourceView, 'unfoldMappingSource'> = { unfoldMappingSource: jest.fn() };
      const notAView: Pick<IQuerySource, 'referenceValue'> & { unfoldMappingSource: boolean } =
        { referenceValue: 'data.csv', unfoldMappingSource: true };
      expect(isQuerySourceLogicalSourceView(<IQuerySourceLogicalSourceView> view)).toBe(true);
      expect(isQuerySourceLogicalSourceView(createQuerySource('data.csv'))).toBe(false);
      expect(isQuerySourceLogicalSourceView(<IQuerySource> <Pick<IQuerySource, 'referenceValue'>> notAView))
        .toBe(false);
    });
  });

  describe('getUnidentifiedLogicalSource', () => {
    it('should give the logical source of a SOURCE operation, with the context to read it with', () => {
      const sourceContext = new ActionContext({ key: 'value' });
      const mappingSource: MappingSource = {
        ...RAF.createMappingSource({ ...logicalSource, iterator: 'SELECT * {}' }, []),
        metadata: { sourceContext },
      };
      expect(getUnidentifiedLogicalSource(mappingSource)).toEqual({
        type: 'logicalSource',
        sourceType: 'document',
        value: 'data.csv',
        referenceFormulation: 'ex:CSV',
        iterator: 'SELECT * {}',
        context: sourceContext,
      });
    });
  });

  describe('isQuerySourceUnidentifiedLogicalSource', () => {
    const unidentified: IQuerySourceUnidentifiedLogicalSource =
      { type: 'logicalSource', sourceType: 'database', value: 'data.csv', referenceFormulation: 'ex:CSV' };

    it('should accept a logical source of any source type, which actors support or not', () => {
      expect(isQuerySourceUnidentifiedLogicalSource(unidentified)).toBe(true);
    });

    it('should reject a logical source without a source type as string', () => {
      const { sourceType: _sourceType, ...withoutSourceType } = unidentified;
      expect(isQuerySourceUnidentifiedLogicalSource(withoutSourceType)).toBe(false);
      const numberSourceType: object = { ...withoutSourceType, sourceType: 1 };
      expect(isQuerySourceUnidentifiedLogicalSource(<typeof withoutSourceType> numberSourceType)).toBe(false);
    });
  });

  describe('identifyLogicalSource', () => {
    const mappingSource = RAF.createMappingSource({ ...logicalSource, sourceType: 'database' }, []);
    const logical: Pick<IQuerySourceLogicalSource, 'referenceFormulation'> = { referenceFormulation: 'ex:CSV' };
    const logicalSourceQuerySource = <IQuerySourceLogicalSource> logical;

    /**
     * Create a mediator that identifies every query source as the given one.
     * @param source The identified query source.
     * @return The mediator.
     */
    function createMediator(source: IQuerySource): MediatorQuerySourceIdentify {
      const mediator: Pick<MediatorQuerySourceIdentify, 'mediate'> =
        { mediate: async() => ({ querySource: { source }}) };
      return <MediatorQuerySourceIdentify> mediator;
    }

    it('should give the query source of the logical source of a SOURCE operation', async() => {
      const context = new ActionContext();
      const mediator = createMediator(logicalSourceQuerySource);
      jest.spyOn(mediator, 'mediate');
      await expect(identifyLogicalSource(mediator, mappingSource, context)).resolves
        .toEqual({ source: logicalSourceQuerySource });
      expect(mediator.mediate)
        .toHaveBeenCalledWith({ querySourceUnidentified: getUnidentifiedLogicalSource(mappingSource), context });
    });

    it('should reject a query source that is no logical source, as for a source type without actor', async() => {
      const mediator = createMediator(createQuerySource('data.csv'));
      await expect(identifyLogicalSource(mediator, mappingSource, new ActionContext()))
        .rejects.toThrow('No configured actor supports source type database with reference formulation ex:CSV, ' +
          'of the logical source data.csv');
    });
  });

  describe('isQuerySourceLogicalSource', () => {
    it('should only accept the query sources with a reference formulation', () => {
      const logical: Pick<IQuerySourceLogicalSource, 'referenceFormulation'> = { referenceFormulation: 'ex:CSV' };
      expect(isQuerySourceLogicalSource(<IQuerySourceLogicalSource> logical)).toBe(true);
      expect(isQuerySourceLogicalSource(createQuerySource('data.csv'))).toBe(false);
    });
  });

  describe('mapOperationVariables', () => {
    it('should replace the variables of a copy, which shares the metadata and the other terms', () => {
      const querySource: IQuerySourceWrapper = { source: createQuerySource('data.csv') };
      const AF = new AlgebraFactory(DF);
      const iri = DF.namedNode('ex:iri');
      const operation = AF.createExtend(
        AF.createJoin([
          assignOperationSource(
            RAF.createMappingSource(logicalSource, [{ variable: DF.variable('a'), reference: 'r' }]),
            querySource,
          ),
          AF.createPattern(DF.variable('a'), iri, DF.quad(DF.variable('c'), iri, iri)),
        ]),
        DF.variable('b'),
        AF.createOperatorExpression('concat', [ DF.variable('a'), iri ].map(term => AF.createTermExpression(term))),
      );

      // Metadata is not traversed, so a variable in it keeps its name
      const metadataSource: Pick<IQuerySource, 'referenceValue'> & { variable: RDF.Variable } =
        { referenceValue: 'metadata', variable: DF.variable('a') };
      const source = <IQuerySource> <Pick<IQuerySource, 'referenceValue'>> metadataSource;
      const copy = mapOperationVariables(
        assignOperationSource(operation, { source }),
        variable => DF.variable(`${variable.value}2`),
      );
      expect(getOperationSource(copy)?.source).toEqual(metadataSource);
      expect(copy).toMatchObject({
        variable: DF.variable('b2'),
        input: { input: [
          { iterator: undefined, references: [{ variable: DF.variable('a2'), reference: 'r' }]},
          { type: 'pattern', subject: DF.variable('a2'), object: { subject: DF.variable('c2') }},
        ]},
        expression: { args: [{ term: DF.variable('a2') }, { term: iri }]},
      });
      const [ sourceCopy, patternCopy ] = (<Algebra.Join> copy.input).input;
      expect((<Algebra.TermExpression> (<Algebra.OperatorExpression> copy.expression).args[1]).term).toBe(iri);
      const expectedPattern = AF.createPattern(DF.variable('a2'), iri, DF.quad(DF.variable('c2'), iri, iri));
      expect((<Algebra.Pattern> patternCopy).equals(expectedPattern)).toBe(true);
      expect(getOperationSource(sourceCopy)).toBe(querySource);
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
      const names = [ FUNCTION_INTERNAL_BLANK_NODE, FUNCTION_MAPPING_TO_IRI, FUNCTION_MAPPING_IRI_SAFE ];
      expect(new Set(names).size).toBe(3);
      expect(names.every(name => name.startsWith('internal://'))).toBe(true);
    });
  });

  describe('encodeForIri', () => {
    it('should percent-encode reserved characters, and keep unreserved and non-ASCII characters', () => {
      expect(encodeForIri('Zoë Krüger/a-b_c.d~e?(1)')).toBe('Zoë%20Krüger%2Fa-b_c.d~e%3F%281%29');
      expect(encodeForIri('a b c')).toBe('a%20b%20c');
    });

    it('should percent-encode the characters outside ucschar, such as noncharacters and tags', () => {
      expect(encodeForIri('a\u{1F600}\u{2A6D6}\u{E1000}')).toBe('a\u{1F600}\u{2A6D6}\u{E1000}');
      expect(encodeForIri('\u{1FFFE}')).toBe('%F0%9F%BF%BE');
      expect(encodeForIri('\u{E0001}')).toBe('%F3%A0%80%81');
    });
  });

  describe('encodeForUri', () => {
    it('should percent-encode everything but unreserved ASCII characters', () => {
      expect(encodeForUri('Zoë a/b!\'()*-_.~')).toBe('Zo%C3%AB%20a%2Fb%21%27%28%29%2A-_.~');
    });

    it('should encode a lone surrogate as the replacement character, as encodeForIri does', () => {
      expect(encodeForUri('a\uD800')).toBe('a%EF%BF%BD');
      expect(encodeForIri('a\uD800')).toBe('a%EF%BF%BD');
    });
  });
});
