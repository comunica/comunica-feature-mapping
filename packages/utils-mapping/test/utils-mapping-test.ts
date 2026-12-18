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
  encodeForIri,
  encodeForUri,
  FUNCTION_INTERNAL_BLANK_NODE,
  FUNCTION_MAPPING_IRI_SAFE,
  FUNCTION_MAPPING_TO_IRI,
  FUNCTION_MAPPING_TO_LITERAL,
  getIriWordBindings,
  getIriWords,
  getKnownBinding,
  getKnownBindingOfTerm,
  getKnownBindings,
  getTermOfKnownBinding,
  getIriValueEncoding,
  getMappingSources,
  getOutermostConstructs,
  getValuesEncodedAs,
  knownBindingsMayBeEqual,
  mapMappingSources,
  isMappingSource,
  IRI_VALUE_ENCODINGS,
  isQuerySourceView,
  isSimplifiableExpressionFunction,
  KeysQueryParseMapping,
  mapOperationVariables,
  MappingAlgebraFactory,
  QuerySourceBindingsOnly,
  readsSameRecords,
  resolveCalledFunctions,
  toAbsoluteIri,
  TypesMapping,
  unionKnownBindings,
  wordsMayBeEqual,
  wrapPromisedBindingsStream,
} from '../lib';
import type { IQuerySourceView, MappingSource } from '../lib';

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
 * @param parts The parts of the template: a string is fixed text, a variable a referenced value.
 * @return The call.
 */
function toIri(...parts: (string | RDF.Variable | Algebra.Expression)[]): Algebra.Expression {
  const AF = new AlgebraFactory(DF);
  return AF.createNamedExpression(DF.namedNode(FUNCTION_MAPPING_TO_IRI), [ BASE_IRI, 'iri', ...parts ]
    .map(part => typeof part === 'string' ?
      AF.createTermExpression(DF.literal(part)) :
      'termType' in part ? AF.createTermExpression(part) : part));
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

  describe('getIriWords', () => {
    const AF = new AlgebraFactory(DF);
    const base = BASE_IRI;

    it('should give the word of an IRI', () => {
      expect(getIriWords(AF.createTermExpression(DF.namedNode(`${base}a`)))).toEqual([[ `${base}a` ]]);
      expect(getIriWords(AF.createTermExpression(DF.literal('a')))).toBeUndefined();
      expect(getIriWords(AF.createTermExpression(DF.variable('a')))).toBeUndefined();
    });

    it('should give the words of to-iri, with and without its base IRI', () => {
      expect(getIriWords(toIri('http://example.org/stops/', DF.variable('id'))))
        .toEqual([[ 'http://example.org/stops/', undefined ], [ base, 'http://example.org/stops/', undefined ]]);
      // A part that is no string is some string all the same
      const call = AF.createOperatorExpression('str', [ AF.createTermExpression(DF.variable('id')) ]);
      expect(getIriWords(toIri('stops/', call, '.html')))
        .toEqual([[ 'stops/', undefined, '.html' ], [ base, 'stops/', undefined, '.html' ]]);
    });

    it('should take a value that a template references twice as two variables', () => {
      const id = DF.variable('id');
      const [ word ] = getIriWords(toIri('http://example.org/', id, id))!;
      expect(word).toEqual([ 'http://example.org/', undefined, undefined ]);
      // So the words may be equal, although no value of ?id repeated gives the IRI: the answer only drops what never is
      expect(wordsMayBeEqual(word, [ 'http://example.org/ab' ])).toBe(true);
      expect(wordsMayBeEqual(word, [ 'http://example.com/aa' ])).toBe(false);
    });

    it('should read a constant IRI as fixed text, as to-iri inserts its value', () => {
      expect(getIriWords(toIri('http://example.org/', AF.createTermExpression(DF.namedNode('ex:a')))))
        .toEqual([[ 'http://example.org/ex:a' ], [ base, 'http://example.org/ex:a' ]]);
    });

    it('should give no words of other expressions', () => {
      expect(getIriWords(AF.createNamedExpression(DF.namedNode(FUNCTION_MAPPING_TO_LITERAL), [])))
        .toBeUndefined();
      // A base IRI that is no constant makes no term generator
      const variableBase = AF.createNamedExpression(DF.namedNode(FUNCTION_MAPPING_TO_IRI), [ 'b', 'iri', 'a' ]
        .map(name => AF.createTermExpression(name === 'b' ? DF.variable(name) : DF.literal(name))));
      expect(getIriWords(variableBase)).toBeUndefined();
      expect(getIriWords(AF.createOperatorExpression('iri', [ AF.createTermExpression(DF.literal('a')) ])))
        .toBeUndefined();
    });
  });

  describe('known bindings', () => {
    const AF = new AlgebraFactory(DF);
    const stops = toIri('http://example.org/stops/', DF.variable('id'));
    const routes = toIri('http://example.org/routes/', DF.variable('id'));
    const route = AF.createTermExpression(DF.namedNode('http://example.org/routes/1'));
    const literal = AF.createTermExpression(DF.literal('1'));

    it('should know the words of an IRI or a to-iri call, a constant, and nothing of a variable', () => {
      expect(getKnownBinding(route)).toEqual({ iriWords: [[ 'http://example.org/routes/1' ]]});
      expect(getKnownBinding(stops)).toEqual({ iriWords: getIriWords(stops) });
      expect(getKnownBinding(literal)).toEqual({ term: DF.literal('1') });
      expect(getKnownBinding(AF.createTermExpression(DF.variable('id')))).toBeUndefined();
      expect(getKnownBindingOfTerm(DF.quad(DF.variable('s'), DF.namedNode('ex:p'), DF.literal('o')))).toBeUndefined();
    });

    it('should know what a value is that is one of some values', () => {
      const stop1 = getKnownBindingOfTerm(DF.namedNode('http://example.org/stops/1'));
      const stop2 = getKnownBindingOfTerm(DF.namedNode('http://example.org/stops/2'));
      const one = getKnownBindingOfTerm(DF.literal('1'));
      expect(unionKnownBindings([ stop1, stop1 ])).toEqual(stop1);
      expect(unionKnownBindings([ stop1, stop2, getKnownBinding(stops) ]))
        .toEqual({ iriWords: [[ 'http://example.org/stops/1' ], [ 'http://example.org/stops/2' ], ...getIriWords(stops)! ]});
      expect(unionKnownBindings([ one, getKnownBindingOfTerm(DF.literal('1')) ])).toEqual(one);
      expect(unionKnownBindings([ one, getKnownBindingOfTerm(DF.literal('2')) ])).toBeUndefined();
      expect(unionKnownBindings([ stop1, one ])).toBeUndefined();
      expect(unionKnownBindings([ one, stop1 ])).toBeUndefined();
      expect(unionKnownBindings([ stop1, undefined ])).toBeUndefined();
      expect(unionKnownBindings([])).toBeUndefined();
    });

    it('should know the term of a known binding that is one term', () => {
      const routeIri = DF.namedNode('http://example.org/routes/1');
      expect(getTermOfKnownBinding({ iriWords: [[ routeIri.value ], [ routeIri.value ]]})).toEqual(routeIri);
      expect(getTermOfKnownBinding({ term: DF.literal('1') })).toEqual(DF.literal('1'));
      expect(getTermOfKnownBinding({ iriWords: [[ routeIri.value ], [ 'http://example.org/routes/2' ]]})).toBeUndefined();
      expect(getTermOfKnownBinding({ iriWords: getIriWords(stops)! })).toBeUndefined();
      expect(getTermOfKnownBinding({ iriWords: [[ undefined ]]})).toBeUndefined();
      expect(getTermOfKnownBinding(undefined)).toBeUndefined();
    });

    it('should know the IRIs that an operation binds its variables to', () => {
      const literalBind = AF.createExtend(dataOf('id'), DF.variable('l'), literal);
      expect(getKnownBindings(AF.createExtend(literalBind, DF.variable('stop'), stops)))
        .toEqual(new Map([[ 'stop', { iriWords: getIriWords(stops) }]]));
    });

    it('should only tell bindings apart that are never the same term', () => {
      const routeBinding = getKnownBinding(route);
      expect(knownBindingsMayBeEqual(getKnownBinding(routes), routeBinding)).toBe(true);
      expect(knownBindingsMayBeEqual(getKnownBinding(stops), routeBinding)).toBe(false);
      expect(knownBindingsMayBeEqual(getKnownBinding(stops), getKnownBinding(routes))).toBe(false);
      expect(knownBindingsMayBeEqual(getKnownBinding(literal), routeBinding)).toBe(false);
      expect(knownBindingsMayBeEqual(getKnownBinding(literal), { term: DF.literal('1') })).toBe(true);
      expect(knownBindingsMayBeEqual(getKnownBinding(stops), undefined)).toBe(true);
    });
  });

  describe('getIriWordBindings', () => {
    const AF = new AlgebraFactory(DF);
    const stops = toIri('stops/', DF.variable('id'));
    const stopsWords = getIriWords(stops);
    const bindStop = (input: Algebra.Operation, variable: string): Algebra.Operation =>
      AF.createExtend(input, DF.variable(variable), stops);
    const bound = (variable: string): Algebra.Expression =>
      AF.createOperatorExpression('bound', [ AF.createTermExpression(DF.variable(variable)) ]);

    it('should find the words of the IRIs that a BIND binds a variable to', () => {
      expect(getIriWordBindings(AF.createProject(bindStop(dataOf('id'), 'stop'), [ DF.variable('stop') ])))
        .toEqual(new Map([[ 'stop', stopsWords ]]));
      const literal = AF.createExtend(dataOf('id'), DF.variable('l'), AF.createTermExpression(DF.literal('l')));
      expect(getIriWordBindings(literal)).toEqual(new Map());
    });

    it('should look through filters, and only keep the projected variables', () => {
      const operation = bindStop(bindStop(dataOf('id'), 'stop'), 'other');
      expect(getIriWordBindings(AF.createFilter(operation, bound('id'))))
        .toEqual(new Map([[ 'stop', stopsWords ], [ 'other', stopsWords ]]));
      expect(getIriWordBindings(AF.createProject(operation, [ DF.variable('id'), DF.variable('stop') ])))
        .toEqual(new Map([[ 'stop', stopsWords ]]));
    });

    it('should unite the words of the operands of a join that bind a variable', () => {
      const iri = AF.createExtend(dataOf('b'), DF.variable('stop'), AF.createTermExpression(DF.namedNode('ex:a')));
      expect(getIriWordBindings(AF.createJoin([ bindStop(dataOf('id'), 'stop'), iri ])))
        .toEqual(new Map([[ 'stop', [ ...stopsWords!, [ 'ex:a' ]]]]));
      // An operand that no other operand mentions keeps its words
      expect(getIriWordBindings(AF.createJoin([ bindStop(dataOf('id'), 'stop'), dataOf('b') ])))
        .toEqual(new Map([[ 'stop', stopsWords ]]));
    });

    it('should leave out a variable that another operand of a join binds otherwise, or reads', () => {
      const child = bindStop(dataOf('id'), 'stop');
      expect(getIriWordBindings(AF.createJoin([ child, dataOf('stop') ]))).toEqual(new Map());
      // The walk does not tell reading from binding
      expect(getIriWordBindings(AF.createJoin([ child, AF.createFilter(dataOf('b'), bound('stop')) ])))
        .toEqual(new Map());
    });

    it('should stop at any other operation', () => {
      const child = bindStop(dataOf('id'), 'stop');
      expect(getIriWordBindings(AF.createUnion([ child, child ]))).toEqual(new Map());
      expect(getIriWordBindings(AF.createDistinct(child))).toEqual(new Map());
      expect(getIriWordBindings(AF.createLeftJoin(child, dataOf('b')))).toEqual(new Map());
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
