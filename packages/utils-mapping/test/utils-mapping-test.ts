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
import { ArrayIterator, AsyncIterator, TransformIterator } from 'asynciterator';
import { DataFactory } from 'rdf-data-factory';
import {
  createDistinctQuads,
  datatypeInteger,
  datatypeString,
  encodeForIri,
  encodeForUri,
  FUNCTION_INTERNAL_BLANK_NODE,
  FUNCTION_MAPPING_IRI_SAFE,
  FUNCTION_MAPPING_TO_IRI,
  FUNCTION_MAPPING_TO_LANGSTR,
  FUNCTION_MAPPING_TO_LITERAL,
  getKnownBinding,
  getKnownBindingOfTerm,
  getKnownBindings,
  getTermOfKnownBinding,
  getTermsWithStringValue,
  isMorePrecise,
  getIriValueEncoding,
  getMappingSources,
  getOutermostConstructs,
  getReferenceFacts,
  getValuesEncodedAs,
  knownBindingsMayBeEqual,
  mapMappingSources,
  isMappingSource,
  IRI_VALUE_ENCODINGS,
  getOperationView,
  getView,
  KeysQueryParseMapping,
  mapOperationVariables,
  MappingAlgebraFactory,
  QuerySourceBindingsOnly,
  readsSameRecords,
  toAbsoluteIri,
  TypesMapping,
  unionKnownBindings,
  VRanges,
  wordsMayBeEqual,
  wrapPromisedBindingsStream,
} from '../lib';
import type { IQuerySourceView, KnownBinding, MappingSource, WordTerms } from '../lib';
import type { MappingArgument } from './mappingCall';
import { mappingCall } from './mappingCall';

const DF = new DataFactory();
const RAF = new MappingAlgebraFactory();
const BASE_IRI = 'http://example.org/';

/**
 * Create the data that a body is over: a join of a pattern per variable, which binds that variable.
 * @param variables The names of the variables.
 * @return The join.
 */
function dataOf(...variables: string[]): Algebra.Operation {
  const AF = new AlgebraFactory(DF);
  return AF.createJoin(variables.map(variable => AF.createPattern(DF.variable('s'), DF.namedNode(`${BASE_IRI}p`), DF.variable(variable))));
}

/**
 * Create a call of to-iri, with the base IRI http://example.org/ and the iri encoding.
 * @param parts The parts of the template.
 * @return The call.
 */
function toIri(...parts: MappingArgument[]): Algebra.Expression {
  return mappingCall(FUNCTION_MAPPING_TO_IRI, BASE_IRI, 'iri', ...parts);
}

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

  describe('getView', () => {
    it('should only give the query sources that unfold patterns', () => {
      const view: Pick<IQuerySourceView, 'unfoldPattern'> = { unfoldPattern: jest.fn() };
      const notAView: Pick<IQuerySource, 'referenceValue'> & { unfoldPattern: boolean } =
        { referenceValue: 'data.csv', unfoldPattern: true };
      expect(getView(<IQuerySourceView> view)).toBe(view);
      expect(getView(createQuerySource('data.csv'))).toBeUndefined();
      expect(getView(<IQuerySource> <Pick<IQuerySource, 'referenceValue'>> notAView)).toBeUndefined();
      expect(getView(undefined)).toBeUndefined();
    });
  });

  describe('getOperationView', () => {
    it('should give the view that an operation is assigned to, also if its blank nodes are skolemized', () => {
      const view = <IQuerySourceView> <Pick<IQuerySourceView, 'unfoldPattern'>> { unfoldPattern: jest.fn() };
      const operation = new AlgebraFactory(DF).createNop();
      const getViewOf = (source: IQuerySource): IQuerySourceView | undefined =>
        getOperationView(assignOperationSource(operation, { source }));
      expect(getViewOf(view)).toBe(view);
      expect(getViewOf(<IQuerySource> <unknown> { innerSource: view })).toBe(view);
      expect(getViewOf(createQuerySource('data.csv'))).toBeUndefined();
      expect(getOperationView(operation)).toBeUndefined();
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

  describe('wordsMayBeEqual', () => {
    const stops = 'http://example.org/stops/';

    it('should compare words without variables as strings', () => {
      expect(wordsMayBeEqual([ stops, '1' ], [ `${stops}1` ])).toBe(true);
      expect(wordsMayBeEqual([ `${stops}1` ], [ `${stops}2` ])).toBe(false);
      expect(wordsMayBeEqual([], [ '' ])).toBe(true);
      expect(wordsMayBeEqual([], [ 'a' ])).toBe(false);
    });

    it('should let a variable stand for any string, also none', () => {
      expect(wordsMayBeEqual([ stops, undefined ], [ `${stops}par_4_1` ])).toBe(true);
      expect(wordsMayBeEqual([ stops, undefined ], [ stops ])).toBe(true);
      expect(wordsMayBeEqual([ stops, undefined ], [ 'http://example.org/routes/1' ])).toBe(false);
      expect(wordsMayBeEqual([], [ undefined ])).toBe(true);
    });

    it('should match the strings between variables in order', () => {
      const word = [ 'a', undefined, '-', undefined, '.csv' ];
      expect(wordsMayBeEqual(word, [ 'ab-c.csv' ])).toBe(true);
      expect(wordsMayBeEqual(word, [ 'a-.csv' ])).toBe(true);
      expect(wordsMayBeEqual(word, [ 'abc.csv' ])).toBe(false);
      expect(wordsMayBeEqual(word, [ 'ab-c.json' ])).toBe(false);
    });

    it('should solve an equation with variables on both sides', () => {
      expect(wordsMayBeEqual([ stops, undefined ], [ 'http://example.org/', undefined ])).toBe(true);
      expect(wordsMayBeEqual([ stops, undefined ], [ 'http://example.org/routes/', undefined ])).toBe(false);
      expect(wordsMayBeEqual([ undefined, '.csv' ], [ 'a', undefined ])).toBe(true);
      expect(wordsMayBeEqual([ undefined, '.csv' ], [ undefined, '.json' ])).toBe(false);
      expect(wordsMayBeEqual([ 'a', undefined, 'c' ], [ undefined, 'b', undefined ])).toBe(true);
    });
  });

  describe('known bindings', () => {
    const AF = new AlgebraFactory(DF);
    const id = DF.variable('id');
    const iriKind = DF.namedNode('');
    const stops = toIri('http://example.org/stops/', id);
    const stopsWords = [[ 'http://example.org/stops/', undefined ], [ BASE_IRI, 'http://example.org/stops/', undefined ]];
    const routes = toIri('http://example.org/routes/', id);
    const route = AF.createTermExpression(DF.namedNode('http://example.org/routes/1'));
    const literal = AF.createTermExpression(DF.literal('1'));
    const stopNames = mappingCall(FUNCTION_MAPPING_TO_LITERAL, datatypeString, 'stop ', id);
    const routeNames = mappingCall(FUNCTION_MAPPING_TO_LITERAL, datatypeString, 'route ', id);

    it('should know the word of an IRI or literal, a constant of another term type, and nothing of a variable', () => {
      expect(getKnownBinding(route)).toEqual([{ termKind: iriKind, words: [[ 'http://example.org/routes/1' ]]}]);
      expect(getKnownBinding(literal)).toEqual([{ termKind: DF.literal(''), words: [[ '1' ]]}]);
      expect(getKnownBindingOfTerm(DF.literal('a', { language: 'en', direction: 'rtl' })))
        .toEqual([{ termKind: DF.literal('', { language: 'en', direction: 'rtl' }), words: [[ 'a' ]]}]);
      expect(getKnownBindingOfTerm(DF.blankNode('b'))).toEqual({ term: DF.blankNode('b') });
      expect(getKnownBinding(AF.createTermExpression(id))).toBeUndefined();
      expect(getKnownBindingOfTerm(DF.quad(DF.variable('s'), DF.namedNode('ex:p'), DF.literal('o')))).toBeUndefined();
    });

    it('should know the words of to-iri, with and without its base IRI', () => {
      expect(getKnownBinding(stops)).toEqual([{ termKind: iriKind, words: stopsWords }]);
      // A part that is no constant is some string all the same
      expect(getKnownBinding(toIri('stops/', mappingCall(FUNCTION_MAPPING_IRI_SAFE, id), '.html'))).toEqual([{
        termKind: iriKind,
        words: [[ 'stops/', undefined, '.html' ], [ BASE_IRI, 'stops/', undefined, '.html' ]],
      }]);
    });

    it('should know the words of to-literal and to-langstr with a constant datatype or language tag', () => {
      expect(getKnownBinding(mappingCall(FUNCTION_MAPPING_TO_LITERAL, datatypeInteger, '1', id)))
        .toEqual([{ termKind: DF.literal('', datatypeInteger), words: [[ '1', undefined ]]}]);
      expect(getKnownBinding(mappingCall(FUNCTION_MAPPING_TO_LANGSTR, 'en', id)))
        .toEqual([{ termKind: DF.literal('', 'en'), words: [[ undefined ]]}]);
      expect(getKnownBinding(mappingCall(FUNCTION_MAPPING_TO_LITERAL, id, 'a'))).toBeUndefined();
      // The STR of a known term keeps its words, and that of anything else is an xsd:string literal of any word
      const stringKind = DF.literal('', datatypeString);
      const strOf = (argument: Algebra.Expression): Algebra.Expression =>
        AF.createOperatorExpression('str', [ argument ]);
      expect(getKnownBinding(strOf(stopNames))).toEqual([{ termKind: stringKind, words: [[ 'stop ', undefined ]]}]);
      expect(getKnownBinding(strOf(AF.createTermExpression(id))))
        .toEqual([{ termKind: stringKind, words: [[ undefined ]]}]);
      expect(getKnownBinding(strOf(AF.createTermExpression(DF.blankNode('b')))))
        .toEqual([{ termKind: stringKind, words: [[ undefined ]]}]);
      expect(getKnownBinding(mappingCall(FUNCTION_MAPPING_TO_LANGSTR, 'not a tag', 'a'))).toBeUndefined();
    });

    it('should take a value that a template references twice as two variables', () => {
      const [{ words: [ word ] }] = <WordTerms[]> getKnownBinding(toIri('http://example.org/', id, id));
      expect(word).toEqual([ 'http://example.org/', undefined, undefined ]);
      // So the words may be equal, although no value of ?id repeated gives the IRI: the answer only drops what never is
      expect(wordsMayBeEqual(word, [ 'http://example.org/ab' ])).toBe(true);
      expect(wordsMayBeEqual(word, [ 'http://example.com/aa' ])).toBe(false);
    });

    it('should know nothing of other expressions', () => {
      expect(getKnownBinding(mappingCall(FUNCTION_MAPPING_IRI_SAFE, id))).toBeUndefined();
      expect(getKnownBinding(AF.createOperatorExpression('iri', [ literal ]))).toBeUndefined();
    });

    it('should know what a value is that is one of some values', () => {
      const stop1 = getKnownBindingOfTerm(DF.namedNode('http://example.org/stops/1'));
      const stop2 = getKnownBindingOfTerm(DF.namedNode('http://example.org/stops/2'));
      const one = getKnownBindingOfTerm(DF.literal('1'));
      const blank = getKnownBindingOfTerm(DF.blankNode('b'));
      expect(unionKnownBindings([ stop1, stop1 ])).toEqual(stop1);
      expect(unionKnownBindings([ stop1, stop2, getKnownBinding(stops) ])).toEqual([{
        termKind: iriKind,
        words: [[ 'http://example.org/stops/1' ], [ 'http://example.org/stops/2' ], ...stopsWords ],
      }]);
      expect(unionKnownBindings([ one, getKnownBindingOfTerm(DF.literal('2')) ]))
        .toEqual([{ termKind: DF.literal(''), words: [[ '1' ], [ '2' ]]}]);
      // Each kind keeps its own words
      expect(unionKnownBindings([ one, stop1, getKnownBindingOfTerm(DF.literal('1', datatypeInteger)), one ])).toEqual([
        { termKind: DF.literal(''), words: [[ '1' ]]},
        { termKind: iriKind, words: [[ 'http://example.org/stops/1' ]]},
        { termKind: DF.literal('', datatypeInteger), words: [[ '1' ]]},
      ]);
      expect(unionKnownBindings([ blank, getKnownBindingOfTerm(DF.blankNode('b')) ])).toEqual(blank);
      expect(unionKnownBindings([ blank, getKnownBindingOfTerm(DF.blankNode('c')) ])).toBeUndefined();
      expect(unionKnownBindings([ stop1, blank ])).toBeUndefined();
      expect(unionKnownBindings([ blank, stop1 ])).toBeUndefined();
      expect(unionKnownBindings([ stop1, undefined ])).toBeUndefined();
      expect(unionKnownBindings([])).toBeUndefined();
    });

    it('should know the term of a known binding that is one term', () => {
      const routeIri = DF.namedNode('http://example.org/routes/1');
      const english = DF.literal('a', { language: 'en', direction: 'ltr' });
      const sameWords = [[ routeIri.value ], [ 'http://example.org/', 'routes/1' ]];
      expect(getTermOfKnownBinding([{ termKind: iriKind, words: sameWords }])).toEqual(routeIri);
      expect(getTermOfKnownBinding(getKnownBindingOfTerm(english))).toEqual(english);
      const integer = DF.literal('1', datatypeInteger);
      expect(getTermOfKnownBinding(getKnownBindingOfTerm(integer))).toEqual(integer);
      expect(getTermOfKnownBinding({ term: DF.blankNode('b') })).toEqual(DF.blankNode('b'));
      const otherWords = [[ routeIri.value ], [ 'http://example.org/routes/2' ]];
      expect(getTermOfKnownBinding([{ termKind: iriKind, words: otherWords }])).toBeUndefined();
      expect(getTermOfKnownBinding(getKnownBinding(stops))).toBeUndefined();
      expect(getTermOfKnownBinding([{ termKind: iriKind, words: [[ undefined ]]}])).toBeUndefined();
      expect(getTermOfKnownBinding([ iriKind, DF.literal('') ]
        .map(termKind => ({ termKind, words: [[ routeIri.value ]]})))).toBeUndefined();
      expect(getTermOfKnownBinding(undefined)).toBeUndefined();
    });

    it('should know the terms of a string value that a value may be', () => {
      const strings: WordTerms = { termKind: DF.literal(''), words: [[ undefined ]]};
      const integers: WordTerms = { termKind: DF.literal('', datatypeInteger), words: [[ undefined ]]};
      const json = [ strings, integers ];
      expect(getTermsWithStringValue(json, 'a')).toEqual([ DF.literal('a') ]);
      expect(getTermsWithStringValue(json, '1')).toEqual([ DF.literal('1'), DF.literal('1', datatypeInteger) ]);
      expect(getTermsWithStringValue([ integers ], 'a')).toEqual([]);
      expect(getTermsWithStringValue(getKnownBinding(stops), 'http://example.org/stops/1'))
        .toEqual([ DF.namedNode('http://example.org/stops/1') ]);
      expect(getTermsWithStringValue(getKnownBinding(stops), 'http://example.org/routes/1')).toEqual([]);
      expect(getTermsWithStringValue(getKnownBindingOfTerm(DF.blankNode('b')), 'b')).toEqual([]);
      // The words of a kind only say something of that kind
      const stopOrJson = unionKnownBindings([ getKnownBinding(stops), json ]);
      expect(getTermsWithStringValue(stopOrJson, 'a')).toEqual([ DF.literal('a') ]);
      // Only a constant may be ill-typed
      const illTyped = DF.literal('a', datatypeInteger);
      expect(getTermsWithStringValue(getKnownBindingOfTerm(illTyped), 'a')).toEqual([ illTyped ]);
      expect(getTermsWithStringValue(undefined, 'a')).toBeUndefined();
    });

    it('should know which of two things that a value is known to be says more', () => {
      const strings: WordTerms = { termKind: DF.literal(''), words: [[ undefined ]]};
      const json = [ strings, { termKind: DF.literal('', datatypeInteger), words: [[ undefined ]]}];
      expect(isMorePrecise([ strings ], json)).toBe(true);
      expect(isMorePrecise(json, [ strings ])).toBe(false);
      const constant = getKnownBindingOfTerm(DF.literal('a'))!;
      expect(isMorePrecise(constant, [ strings ])).toBe(true);
      expect(isMorePrecise([ strings ], constant)).toBe(false);
      expect(isMorePrecise(constant, constant)).toBe(false);
    });

    it('should only tell bindings apart that are never the same term', () => {
      const routeBinding = getKnownBinding(route);
      expect(knownBindingsMayBeEqual(getKnownBinding(routes), routeBinding)).toBe(true);
      expect(knownBindingsMayBeEqual(getKnownBinding(stops), routeBinding)).toBe(false);
      expect(knownBindingsMayBeEqual(getKnownBinding(stops), getKnownBinding(routes))).toBe(false);
      expect(knownBindingsMayBeEqual(getKnownBinding(literal), routeBinding)).toBe(false);
      expect(knownBindingsMayBeEqual(getKnownBinding(literal), getKnownBindingOfTerm(DF.literal('1')))).toBe(true);
      expect(knownBindingsMayBeEqual(getKnownBinding(stops), undefined)).toBe(true);
      expect(knownBindingsMayBeEqual({ term: DF.blankNode('b') }, { term: DF.blankNode('b') })).toBe(true);
      expect(knownBindingsMayBeEqual({ term: DF.blankNode('b') }, routeBinding)).toBe(false);
    });

    it('should tell literals apart by their words, datatype and language', () => {
      const stopNamesBinding = getKnownBinding(stopNames);
      const mayBeStopName = (term: RDF.Term): boolean =>
        knownBindingsMayBeEqual(stopNamesBinding, getKnownBindingOfTerm(term));
      expect(knownBindingsMayBeEqual(stopNamesBinding, getKnownBinding(routeNames))).toBe(false);
      expect(mayBeStopName(DF.literal('stop 1'))).toBe(true);
      expect(mayBeStopName(DF.literal('route 1'))).toBe(false);
      expect(mayBeStopName(DF.literal('stop 1', datatypeInteger))).toBe(false);
      expect(mayBeStopName(DF.literal('stop 1', 'en'))).toBe(false);
      expect(mayBeStopName(DF.namedNode('stop 1'))).toBe(false);
    });

    it('should compare all words of two values, constants or not', () => {
      const oneOf = (...values: string[]): KnownBinding | undefined =>
        unionKnownBindings(values.map(value => getKnownBindingOfTerm(DF.literal(value))));
      expect(knownBindingsMayBeEqual(oneOf('a', 'b'), oneOf('c', 'd', 'b'))).toBe(true);
      expect(knownBindingsMayBeEqual(oneOf('a', 'b'), oneOf('c', 'd', 'e'))).toBe(false);
      const stopNamesOrA = unionKnownBindings([ getKnownBinding(stopNames), oneOf('a') ]);
      expect(knownBindingsMayBeEqual(stopNamesOrA, oneOf('stop 1'))).toBe(true);
      expect(knownBindingsMayBeEqual(stopNamesOrA, oneOf('b'))).toBe(false);
      expect(knownBindingsMayBeEqual(stopNamesOrA, oneOf('b', 'c', 'stop 1'))).toBe(true);
      expect(knownBindingsMayBeEqual(stopNamesOrA, oneOf('b', 'c', 'd'))).toBe(false);
    });

    it('should unite values of more words than a function call takes arguments', () => {
      const words = Array.from({ length: 150_000 }, (_, index) => [ `${index}` ]);
      const values: KnownBinding = [{ termKind: DF.literal('', datatypeString), words }];
      expect(unionKnownBindings([ getKnownBindingOfTerm(DF.literal('0')), values ])).toEqual(values);
    });
  });

  describe('getKnownBindings', () => {
    const AF = new AlgebraFactory(DF);
    const stops = toIri('stops/', DF.variable('id'));
    const stopsBinding = getKnownBinding(stops);
    const bindStop = (input: Algebra.Operation, variable: string): Algebra.Operation =>
      AF.createExtend(input, DF.variable(variable), stops);
    const bound = (variable: string): Algebra.Expression =>
      AF.createOperatorExpression('bound', [ AF.createTermExpression(DF.variable(variable)) ]);

    it('should know what a BIND binds a variable to', () => {
      expect(getKnownBindings(AF.createProject(bindStop(dataOf('id'), 'stop'), [ DF.variable('stop') ])))
        .toEqual(new Map([[ 'stop', stopsBinding ]]));
      const literal = AF.createExtend(dataOf('id'), DF.variable('l'), AF.createTermExpression(DF.literal('l')));
      expect(getKnownBindings(literal)).toEqual(new Map([[ 'l', getKnownBindingOfTerm(DF.literal('l')) ]]));
      const unknown = AF.createExtend(dataOf('id'), DF.variable('l'), AF.createTermExpression(DF.variable('id')));
      expect(getKnownBindings(unknown)).toEqual(new Map());
    });

    it('should know that a copy binds a variable to what the copied variable is bound to', () => {
      const copy = AF.createExtend(bindStop(dataOf('id'), 'stop'), DF.variable('copy'), AF
        .createTermExpression(DF.variable('stop')));
      expect(getKnownBindings(copy)).toEqual(new Map([[ 'stop', stopsBinding ], [ 'copy', stopsBinding ]]));
    });

    it('should know what a SOURCE operation binds the variables of its references to, by the facts it carries', () => {
      const references = [
        { variable: DF.variable('name'), reference: 'name' },
        { variable: DF.variable('age'), reference: 'age' },
      ];
      const mappingSource = <MappingSource> RAF
        .createMappingSource({ sourceUrl: 'people.csv', referenceFormulation: 'ex:CSV' }, references);
      expect(getKnownBindings(mappingSource)).toEqual(new Map());
      const ages = { naturalDatatypes: [ datatypeInteger.value, datatypeString.value ]};
      const referenceFacts = { name: { naturalDatatypes: [ datatypeString.value ]}, age: ages };
      const withFacts = { ...mappingSource, metadata: { referenceFacts }};
      const names = [{ termKind: DF.literal('', datatypeString), words: [[ undefined ]]}];
      const integersAndStrings = [{ termKind: DF.literal('', datatypeInteger), words: [[ undefined ]]}, ...names ];
      expect(getKnownBindings(withFacts)).toEqual(new Map([[ 'name', names ], [ 'age', integersAndStrings ]]));
      expect(getReferenceFacts(withFacts, 'age')).toEqual(ages);
      expect(getReferenceFacts(mappingSource, 'age')).toEqual({});
      // So does a copy of such a variable, as the head of a view over a CSV column becomes
      const copy = AF.createExtend(withFacts, DF.variable('o'), AF.createTermExpression(DF.variable('name')));
      expect(getKnownBindings(copy).get('o')).toEqual(names);
    });

    it('should know the terms of the rows of a VALUES that bind a variable', () => {
      const [ a, b ] = [ 'a', 'b' ].map(value => DF.literal(value));
      const variables = [ 'toString', 'stop', 'unbound' ].map(name => DF.variable(name));
      const values = AF.createValues(variables, [{ stop: a, toString: b }, { stop: b }, {}]);
      expect(getKnownBindings(values)).toEqual(new Map([
        [ 'toString', getKnownBindingOfTerm(b) ],
        [ 'stop', unionKnownBindings([ a, b ].map(term => getKnownBindingOfTerm(term))) ],
      ]));
    });

    it('should look through operations that give solutions of their input, and only keep the projected ones', () => {
      const operation = bindStop(bindStop(dataOf('id'), 'stop'), 'other');
      expect(getKnownBindings(AF.createFilter(operation, bound('id'))))
        .toEqual(new Map([[ 'stop', stopsBinding ], [ 'other', stopsBinding ]]));
      const sliceOfDistinct = AF.createSlice(AF.createDistinct(AF.createOrderBy(operation, [])), 0, 1);
      expect(getKnownBindings(AF.createReduced(sliceOfDistinct))).toEqual(getKnownBindings(operation));
      expect(getKnownBindings(AF.createProject(operation, [ DF.variable('id'), DF.variable('stop') ])))
        .toEqual(new Map([[ 'stop', stopsBinding ]]));
    });

    it('should unite what the operands of a join, OPTIONAL or union bind a variable to', () => {
      const iri = AF.createExtend(dataOf('b'), DF.variable('stop'), AF.createTermExpression(DF.namedNode('ex:a')));
      const united = unionKnownBindings([ stopsBinding, getKnownBindingOfTerm(DF.namedNode('ex:a')) ]);
      const operands: [Algebra.Operation, Algebra.Operation] = [ bindStop(dataOf('id'), 'stop'), iri ];
      expect(getKnownBindings(AF.createJoin(operands))).toEqual(new Map([[ 'stop', united ]]));
      expect(getKnownBindings(AF.createLeftJoin(...operands))).toEqual(new Map([[ 'stop', united ]]));
      expect(getKnownBindings(AF.createUnion(operands))).toEqual(new Map([[ 'stop', united ]]));
      // An operand that no other operand mentions keeps what it binds
      expect(getKnownBindings(AF.createJoin([ bindStop(dataOf('id'), 'stop'), dataOf('b') ])))
        .toEqual(new Map([[ 'stop', stopsBinding ]]));
    });

    it('should leave out a variable that another operand of a join binds otherwise, or reads', () => {
      const child = bindStop(dataOf('id'), 'stop');
      expect(getKnownBindings(AF.createJoin([ child, dataOf('stop') ]))).toEqual(new Map());
      // The walk does not tell reading from binding
      expect(getKnownBindings(AF.createJoin([ child, AF.createFilter(dataOf('b'), bound('stop')) ])))
        .toEqual(new Map());
    });

    it('should know nothing of a variable of the solution of an EXISTS, nor of a copy of it', () => {
      const child = AF.createExtend(bindStop(dataOf('id'), 'stop'), DF.variable('copy'), AF
        .createTermExpression(DF.variable('stop')));
      const vRanges = new VRanges();
      vRanges.addAtTop([ 'stop' ]);
      const outside = { knownBindingsCache: new WeakMap() };
      const inside = { ...outside, existenceScope: { cVars: new Set<string>(), vRanges }};
      // What is cached outside the EXISTS does not hold in it
      const known = getKnownBindings(child, outside);
      expect(known).toEqual(new Map([[ 'stop', stopsBinding ], [ 'copy', stopsBinding ]]));
      expect(getKnownBindings(child, outside)).toBe(known);
      expect(getKnownBindings(child, inside)).toEqual(new Map());
      expect(getKnownBindings(AF.createJoin([ child, child ]), inside)).toEqual(new Map());
      // An operand that does not bind it leaves it the value of the solution, whatever the other one binds it to
      const mappingSource = <MappingSource> RAF.createMappingSource(
        { sourceUrl: 'stops.csv', referenceFormulation: 'ex:CSV' },
        [{ variable: DF.variable('stop'), reference: 'stop' }, { variable: DF.variable('name'), reference: 'name' }],
      );
      const facts = { naturalDatatypes: [ datatypeString.value ]};
      const strings = { ...mappingSource, metadata: { referenceFacts: { stop: facts, name: facts }}};
      for (const operation of [ AF.createUnion([ strings, dataOf('id') ]), AF.createLeftJoin(dataOf('id'), strings) ]) {
        expect([ ...getKnownBindings(operation, outside).keys() ]).toEqual([ 'stop', 'name' ]);
        expect([ ...getKnownBindings(operation, inside).keys() ]).toEqual([ 'name' ]);
      }
    });

    it('should stop at any other operation', () => {
      const child = bindStop(dataOf('id'), 'stop');
      expect(getKnownBindings(AF.createMinus(child, dataOf('b')))).toEqual(new Map());
      expect(getKnownBindings(AF.createGroup(child, [ DF.variable('stop') ], []))).toEqual(new Map());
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

    it('should not fail if it is closed at any moment before the bindings can not be prepared', async() => {
      const emit = jest.spyOn(TransformIterator.prototype, 'emit');
      for (let ticks = 0; ticks < 10; ticks++) {
        const bindingsStream = wrapPromisedBindingsStream(Promise.reject(new Error('no data')), variables);
        bindingsStream.on('error', () => {});
        bindingsStream.read();
        for (let tick = 0; tick < ticks; tick++) {
          await Promise.resolve();
        }
        bindingsStream.destroy();
        await new Promise(setImmediate);
      }
      // An error event that nothing listens for throws
      expect(emit.mock.results.filter(({ type }) => type === 'throw')).toEqual([]);
      emit.mockRestore();
    });

    it('should close the bindings that are prepared after it is closed', async() => {
      const prepared = createPreparedBindingsStream();
      wrapPromisedBindingsStream(Promise.resolve({ bindingsStream: prepared, metadata }), variables).destroy();
      await new Promise(setImmediate);
      expect(prepared.done).toBe(true);
    });

    it('should give the bindings that follow a readable event without bindings', async() => {
      const prepared = new AsyncIterator<Bindings>();
      const preparedBindings: Bindings[] = [];
      prepared.read = () => preparedBindings.shift() ?? null;
      const readBindings = wrapPromisedBindingsStream(
        Promise.resolve({ bindingsStream: prepared, metadata }),
        variables,
      ).toArray();
      await new Promise(setImmediate);

      // The event is only emitted once the prepared bindings are not readable anymore
      prepared.readable = true;
      prepared.readable = false;
      await new Promise(setImmediate);
      preparedBindings.push(bindings);
      prepared.readable = true;
      await new Promise(setImmediate);
      prepared.close();
      await expect(readBindings).resolves.toEqual([ bindings ]);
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

  describe('toAbsoluteIri', () => {
    it('should keep an absolute IRI', () => {
      expect(toAbsoluteIri('http://example.org/a', 'http://base.org/', 'IRI')).toBe('http://example.org/a');
    });

    it('should fail the query on a relative IRI without base IRI', () => {
      expect(() => toAbsoluteIri('a', '', 'IRI')).toThrow(`The mapping generates the invalid IRI 'a'`);
    });

    it('should prepend the base IRI to a relative IRI, instead of resolving it', () => {
      expect(toAbsoluteIri('../a', 'http://base.org/b/', 'IRI')).toBe('http://base.org/b/../a');
      expect(toAbsoluteIri('/a', 'http://base.org/b/', 'IRI')).toBe('http://base.org/b//a');
    });

    it('should fail the query on a value that is not a valid IRI with the base IRI either', () => {
      expect(() => toAbsoluteIri('http://example.org/a b', 'http://base.org/', 'IRI'))
        .toThrow(`The mapping generates the invalid IRI 'http://example.org/a b'`);
    });

    it('should keep a valid URI, and prepend the base IRI to a relative one', () => {
      expect(toAbsoluteIri('http://example.org/a%C3%A9?b#c', 'http://base.org/', 'URI'))
        .toBe('http://example.org/a%C3%A9?b#c');
      expect(toAbsoluteIri('a', 'http://base.org/', 'URI')).toBe('http://base.org/a');
    });

    it('should fail the query on a valid IRI that is not a valid URI, with the base IRI either', () => {
      expect(toAbsoluteIri('http://example.org/Zoë', 'http://base.org/', 'IRI'))
        .toBe('http://example.org/Zoë');
      expect(() => toAbsoluteIri('http://example.org/Zoë', 'http://base.org/', 'URI'))
        .toThrow(`The mapping generates the invalid URI 'http://example.org/Zoë'`);
      expect(() => toAbsoluteIri('Zoë', 'http://base.org/', 'URI'))
        .toThrow(`The mapping generates the invalid URI 'http://base.org/Zoë'`);
    });

    it('should keep an unchecked value with a scheme, and prepend the base IRI to one without', () => {
      expect(toAbsoluteIri('http://example.org/a b', 'http://base.org/', undefined))
        .toBe('http://example.org/a b');
      expect(toAbsoluteIri('a b', 'http://base.org/', undefined)).toBe('http://base.org/a b');
    });
  });

  describe('getIriValueEncoding', () => {
    it('should get an encoding by name, and none that objects inherit', () => {
      expect(getIriValueEncoding('iri')).toBe(IRI_VALUE_ENCODINGS.iri);
      expect(getIriValueEncoding('constructor')).toBeUndefined();
    });
  });

  describe('getValuesEncodedAs', () => {
    it('should decode a text that the encoding gives, and nothing else', () => {
      expect(getValuesEncodedAs('Zo%C3%AB%2Fa', encodeForUri)).toEqual([ 'Zoë/a' ]);
      expect(getValuesEncodedAs('Zoë%2Fa', encodeForIri)).toEqual([ 'Zoë/a' ]);
      expect(getValuesEncodedAs('a/b', encodeForIri)).toEqual([]);
      expect(getValuesEncodedAs('%2f', encodeForIri)).toEqual([]);
      expect(getValuesEncodedAs('%E0%A4%A', encodeForIri)).toEqual([]);
    });

    it('should give the text itself without an encoding', () => {
      expect(getValuesEncodedAs('a/b')).toEqual([ 'a/b' ]);
    });

    it('should give two values for the replacement character, which a lone surrogate is encoded as too', () => {
      expect(getValuesEncodedAs('a%EF%BF%BD', encodeForIri)).toEqual([ 'a\uFFFD', 'a\uD800' ]);
    });
  });
});
