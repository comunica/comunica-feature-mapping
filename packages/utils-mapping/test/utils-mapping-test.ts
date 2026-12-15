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
  createDistinctQuads,
  describeMappingArguments,
  encodeForIri,
  encodeForUri,
  FUNCTION_INTERNAL_BLANK_NODE,
  FUNCTION_MAPPING_IRI_SAFE,
  FUNCTION_MAPPING_TO_IRI,
  getMappingSources,
  getOutermostConstructs,
  mapMappingSources,
  isMappingSource,
  isQuerySourceView,
  IRI_VALUE_ENCODINGS,
  isSimplifiableExpressionFunction,
  KeysQueryParseMapping,
  mapOperationVariables,
  MappingAlgebraFactory,
  QuerySourceBindingsOnly,
  readsSameRecords,
  resolveCalledFunctions,
  TypesMapping,
  wrapPromisedBindingsStream,
} from '../lib';
import type { IQuerySourceView, MappingSource } from '../lib';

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
  describe('MappingSource', () => {
    const querySource: IQuerySourceWrapper = { source: createQuerySource('data.csv') };
    const logicalSource = { sourceUrl: 'data.csv', referenceFormulation: 'ex:CSV' };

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
      const logicalSource = { sourceUrl: 'data.csv', referenceFormulation: 'ex:CSV' };
      expect(isMappingSource(RAF.createMappingSource(logicalSource, []))).toBe(true);
      expect(isMappingSource(RAF.createNop())).toBe(false);
      expect(isMappingSource(DF.variable('v'))).toBe(false);
    });
  });

  describe('readsSameRecords', () => {
    it('should only accept SOURCE operations of the same logical source, in contexts with the same values', () => {
      const logicalSource = { sourceUrl: 'data.csv', referenceFormulation: 'ex:CSV' };
      const credentials = { user: 'u' };
      const inContext = (mappingSource: MappingSource, entries: Record<string, unknown>): MappingSource =>
        ({ ...mappingSource, metadata: { sourceContext: new ActionContext(entries) }});
      const mappingSource = RAF.createMappingSource(logicalSource, []);
      const references = [{ variable: DF.variable('v'), reference: 'r' }];
      expect(readsSameRecords(mappingSource, RAF.createMappingSource(logicalSource, references))).toBe(true);
      const withCredentials = inContext(mappingSource, { credentials });
      expect(readsSameRecords(withCredentials, inContext(mappingSource, { credentials }))).toBe(true);
      // Values are compared by identity, and every key has to be in both
      expect(readsSameRecords(withCredentials, inContext(mappingSource, { credentials: { user: 'u' }}))).toBe(false);
      expect(readsSameRecords(withCredentials, inContext(mappingSource, { other: credentials }))).toBe(false);
      expect(readsSameRecords(withCredentials, inContext(mappingSource, { credentials, other: credentials })))
        .toBe(false);
      expect(readsSameRecords(mappingSource, withCredentials)).toBe(false);
      const otherIterator = RAF.createMappingSource({ ...logicalSource, iterator: '$' }, []);
      expect(readsSameRecords(mappingSource, otherIterator)).toBe(false);
    });
  });

  describe('getMappingSources', () => {
    it('should get the SOURCE operations within an operation, in order', () => {
      const [ people, cities ] = [ 'people.csv', 'cities.csv' ]
        .map(sourceUrl => RAF.createMappingSource({ sourceUrl, referenceFormulation: 'ex:CSV' }, []));
      const pattern = RAF.createPattern(DF.variable('s'), DF.namedNode('ex:p'), DF.variable('o'));
      expect(getMappingSources(RAF.createJoin([ RAF.createProject(people, []), pattern, cities ])))
        .toEqual([ people, cities ]);
    });
  });

  describe('isSimplifiableExpressionFunction', () => {
    it('should accept an expression function with a simplifyCall method only', () => {
      expect(isSimplifiableExpressionFunction({ simplifyCall: () => undefined })).toBe(true);
      expect(isSimplifiableExpressionFunction({ simplifyCall: true })).toBe(false);
      expect(isSimplifiableExpressionFunction({})).toBe(false);
    });
  });

  describe('resolveCalledFunctions', () => {
    const AF = new AlgebraFactory(DF);
    const call = (name: string, args: Algebra.Expression[] = []): Algebra.Expression =>
      AF.createNamedExpression(DF.namedNode(name), args);
    const declaring = { declares: true };
    const resolveFunction = jest.fn(async(functionName: string) =>
      ({ 'ex:declaring': declaring, 'ex:silent': {}})[functionName]);

    it('should give the functions that operations call and that declare the fact', async() => {
      const operations = [
        AF.createExtend(AF.createJoin([]), DF.variable('x'), call('ex:silent', [ call('ex:declaring') ])),
        AF.createFilter(AF.createJoin([]), AF.createOperatorExpression('!', [ call('ex:declaring') ])),
        AF.createFilter(AF.createJoin([]), call('ex:unknown')),
      ];
      const declaresFact = (expressionFunction: object): expressionFunction is typeof declaring =>
        'declares' in expressionFunction;
      await expect(resolveCalledFunctions(operations, resolveFunction, declaresFact))
        .resolves.toEqual(new Map([[ 'ex:declaring', declaring ]]));
      expect(resolveFunction).toHaveBeenCalledTimes(3);
    });
  });

  describe('describeMappingArguments', () => {
    const AF = new AlgebraFactory(DF);
    const variable = AF.createTermExpression(DF.variable('x'));
    const stringOf = (expression: Algebra.Expression): Algebra.Expression =>
      AF.createOperatorExpression('str', [ expression ]);

    it('should describe a constant as fixed text, and any other part as a hole of its string value', () => {
      const call = AF.createOperatorExpression('ucase', [ variable ]);
      const blankNode = AF.createTermExpression(DF.blankNode('b'));
      expect(describeMappingArguments([
        AF.createTermExpression(DF.literal('stop ')),
        variable,
        AF.createTermExpression(DF.namedNode('http://ex.org/')),
        call,
        blankNode,
      ], AF)).toEqual([
        'stop ',
        { text: stringOf(variable) },
        'http://ex.org/',
        { text: stringOf(call) },
        { text: stringOf(blankNode) },
      ]);
    });

    it('should describe a variable as the hole of an encoded value for a function that encodes', () => {
      const encodedHole = { characterClass: '[a-z]' };
      const call = AF.createOperatorExpression('ucase', [ variable ]);
      expect(describeMappingArguments([ variable, call ], AF, () => encodedHole))
        .toEqual([ encodedHole, { text: stringOf(call) }]);
    });
  });

  describe('mapMappingSources', () => {
    it('should replace the SOURCE operations within an operation, and keep the rest', () => {
      const source = RAF.createMappingSource({ sourceUrl: 'data.csv', referenceFormulation: 'ex:CSV' }, []);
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

  describe('createDistinctQuads', () => {
    const algebraFactory = new AlgebraFactory(DF);
    const construct = algebraFactory.createConstruct(algebraFactory.createValues([], [{}]), []);

    it('should give each quad of the constructs once', () => {
      expect(createDistinctQuads([ construct, construct ], algebraFactory))
        .toEqual(algebraFactory.createDistinct(algebraFactory.createUnion([ construct, construct ])));
      expect(createDistinctQuads([ construct ], algebraFactory)).toEqual(algebraFactory.createDistinct(construct));
    });

    it('should give no quads without constructs', () => {
      expect(createDistinctQuads([], algebraFactory)).toEqual(algebraFactory
        .createDistinct(algebraFactory.createConstruct(algebraFactory.createValues([], []), [])));
    });
  });

  describe('getOutermostConstructs', () => {
    const algebraFactory = new AlgebraFactory(DF);
    const construct = algebraFactory.createConstruct(algebraFactory.createValues([], [{}]), []);

    it('should give the constructs that createDistinctQuads combined', () => {
      for (const constructs of [[ construct ], [ construct, construct ]]) {
        expect(getOutermostConstructs(createDistinctQuads(constructs, algebraFactory))).toEqual(constructs);
      }
      expect(getOutermostConstructs(createDistinctQuads([], algebraFactory)))
        .toEqual([ algebraFactory.createConstruct(algebraFactory.createValues([], []), []) ]);
    });

    it('should give the outermost constructs of an operation', () => {
      const nested = algebraFactory.createConstruct(algebraFactory.createProject(construct, []), []);
      expect(getOutermostConstructs(algebraFactory.createUnion([ construct, nested ]))).toEqual([ construct, nested ]);
      expect(getOutermostConstructs(algebraFactory.createValues([], []))).toEqual([]);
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

  describe('mapOperationVariables', () => {
    it('should replace the variables of a copy, which shares the metadata and the other terms', () => {
      const querySource: IQuerySourceWrapper = { source: createQuerySource('data.csv') };
      const logicalSource = { sourceUrl: 'data.csv', referenceFormulation: 'ex:CSV' };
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

  describe('IRI_VALUE_ENCODINGS', () => {
    it('should give the characters of an encoded value for the encodings that encode', () => {
      const value = 'Zoë Krüger/a-b_c.d~e?(1)%';
      const { iri, uri, unsafe } = IRI_VALUE_ENCODINGS;
      expect(iri.encode!(value)).toMatch(new RegExp(`^${iri.encodedCharacterClass}*$`, 'u'));
      expect(uri.encode!(value)).toMatch(new RegExp(`^${uri.encodedCharacterClass}*$`, 'u'));
      expect(iri.encode!(value)).not.toMatch(new RegExp(`^${uri.encodedCharacterClass}*$`, 'u'));
      expect(value).not.toMatch(new RegExp(`^${iri.encodedCharacterClass}*$`, 'u'));
      expect(unsafe.encodedCharacterClass).toBeUndefined();
    });
  });
});
