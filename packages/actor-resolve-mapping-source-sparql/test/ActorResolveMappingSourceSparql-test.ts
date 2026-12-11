import type { MediatorQueryOperation } from '@comunica/bus-query-operation';
import type { MediatorQueryParse } from '@comunica/bus-query-parse';
import type { IActionQuerySourceIdentify, MediatorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import type { IActionResolveMappingSource } from '@comunica/bus-resolve-mapping-source';
import { ActorResolveMappingSource } from '@comunica/bus-resolve-mapping-source';
import { KeysInitQuery, KeysQueryOperation } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { FragmentSelectorShape, IActionContext, IQueryOperationResult, IQuerySource } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory, Algebra as AlgebraTypes } from '@comunica/utils-algebra';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import { RmlAlgebra } from '@comunica/utils-mapping';
import { getOperationSource } from '@comunica/utils-query-operation';
import type * as RDF from '@rdfjs/types';
import { ArrayIterator } from 'asynciterator';
import { DataFactory } from 'rdf-data-factory';
import { ActorResolveMappingSourceSparql } from '../lib/ActorResolveMappingSourceSparql';
import '@comunica/utils-jest';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
const BF = new BindingsFactory(DF);
const FORMATS = 'http://www.w3.org/ns/formats/';
const XSD_INTEGER = DF.namedNode('http://www.w3.org/2001/XMLSchema#integer');

describe('ActorResolveMappingSourceSparql', () => {
  const [ person, age ] = [ 'person', 'age' ].map(name => DF.variable(name));
  // SELECT ?person ?age WHERE { ?person ex:age ?age }
  const pattern = AF.createPattern(person, DF.namedNode('http://example.org/age'), age);
  let operation: Algebra.Operation;
  let actor: ActorResolveMappingSourceSparql;
  let context: IActionContext;
  let selectorShape: FragmentSelectorShape;
  let solutions: RDF.Term[][];
  let mediateQuerySourceIdentify: jest.Mock;
  let mediateQueryOperation: jest.Mock<Promise<IQueryOperationResult>>;
  const querySource = <IQuerySource> <unknown> { getSelectorShape: async() => selectorShape };

  beforeEach(() => {
    operation = AF.createProject(pattern, [ person, age ]);
    // A document only answers patterns
    selectorShape = { type: 'operation', operation: { operationType: 'type', type: AlgebraTypes.Types.PATTERN }};
    solutions = [
      [ DF.namedNode('http://example.org/alice'), DF.literal('30', XSD_INTEGER) ],
      [ DF.blankNode('b0'), DF.literal('Bob', 'en') ],
      [ DF.namedNode('http://example.org/carol') ],
    ];
    mediateQuerySourceIdentify = jest.fn(async() => ({ querySource: { source: querySource }}));
    mediateQueryOperation = jest.fn(async(): Promise<IQueryOperationResult> => <IQueryOperationResult> <unknown> {
      type: 'bindings',
      bindingsStream: new ArrayIterator(solutions.map(terms => BF.bindings(terms
        .map((term, index) => [ index === 0 ? person : age, term ]))), { autoStart: false }),
    });
    actor = new ActorResolveMappingSourceSparql({
      name: 'actor',
      bus: new Bus({ name: 'bus' }),
      mediatorQueryParse: <MediatorQueryParse> <unknown> { mediate: async() => ({ operation }) },
      mediatorQuerySourceIdentify: <MediatorQuerySourceIdentify> <unknown> { mediate: mediateQuerySourceIdentify },
      mediatorQueryOperation: <MediatorQueryOperation> <unknown> { mediate: mediateQueryOperation },
    });
    context = new ActionContext({ [KeysInitQuery.dataFactory.name]: DF });
  });

  /**
   * Create the action of a SPARQL logical source.
   * @param options The parts of the action that differ from a query in SPARQL JSON results over a document.
   * @return The action.
   */
  function createAction(options: Partial<IActionResolveMappingSource> = {}): IActionResolveMappingSource {
    return {
      referenceFormulation: `${FORMATS}SPARQL_Results_JSON`,
      sourceType: RmlAlgebra.SourceTypes.DOCUMENT,
      sourceUrl: 'people.ttl',
      fetchData: () => Promise.reject(new Error('The data is not fetched')),
      iterator: 'SELECT ?person ?age WHERE { ?person <http://example.org/age> ?age }',
      references: [ 'person.value', 'age.value' ],
      context,
      ...options,
    };
  }

  /**
   * Get the query that was evaluated.
   * @return The operation and context of the query.
   */
  function getEvaluatedQuery(): { operation: Algebra.Operation; context: IActionContext } {
    return (<[[{ operation: Algebra.Operation; context: IActionContext }]]> mediateQueryOperation.mock.calls)[0][0];
  }

  it('should be an ActorResolveMappingSource', () => {
    expect(actor).toBeInstanceOf(ActorResolveMappingSource);
  });

  describe('test', () => {
    it.each([ 'CSV', 'JSON' ])('should pass on SPARQL %s results', async(format) => {
      await expect(actor.test(createAction({ referenceFormulation: `${FORMATS}SPARQL_Results_${format}` })))
        .resolves.toPassTestVoid();
    });

    it('should fail on other reference formulations', async() => {
      await expect(actor.test(createAction({ referenceFormulation: `${FORMATS}SPARQL_Results_XML` }))).resolves
        .toFailTest(`actor only supports the reference formulations ${FORMATS}SPARQL_Results_CSV, ${
          FORMATS}SPARQL_Results_JSON`);
    });
  });

  describe('run', () => {
    it('should query a document as a file with its patterns, apart from the options of the outer query', async() => {
      context = context
        .set(KeysQueryOperation.unionDefaultGraph, true)
        .set(KeysQueryOperation.limitIndicator, 1)
        .set(KeysInitQuery.lenient, true);
      await actor.run(createAction());
      const [{ querySourceUnidentified }] = <[IActionQuerySourceIdentify]> mediateQuerySourceIdentify.mock.calls[0];
      expect(querySourceUnidentified).toEqual({ value: 'people.ttl', type: 'file' });
      // Only the pattern is assigned, as the document does not answer the projection
      const { operation: assigned, context: queryContext } = getEvaluatedQuery();
      expect(getOperationSource(assigned)).toBeUndefined();
      expect(getOperationSource((<Algebra.Project> assigned).input)).toEqual({ source: querySource });
      expect(queryContext.get(KeysQueryOperation.querySources)).toEqual([{ source: querySource }]);
      expect(queryContext.has(KeysQueryOperation.unionDefaultGraph)).toBe(false);
      expect(queryContext.has(KeysQueryOperation.limitIndicator)).toBe(false);
      expect(queryContext.has(KeysInitQuery.lenient)).toBe(false);
    });

    it('should query a SPARQL endpoint with the whole query', async() => {
      selectorShape = { type: 'operation', operation: { operationType: 'wildcard' }};
      await actor.run(createAction({ sourceType: RmlAlgebra.SourceTypes.SPARQL_ENDPOINT }));
      const [{ querySourceUnidentified }] = <[IActionQuerySourceIdentify]> mediateQuerySourceIdentify.mock.calls[0];
      expect(querySourceUnidentified).toEqual({ value: 'people.ttl', type: 'sparql' });
      expect(getOperationSource(getEvaluatedQuery().operation)).toEqual({ source: querySource });
    });

    it('should give the fields of the terms of SPARQL JSON results', async() => {
      const { referencedValues } = await actor.run(createAction({
        references: [ 'person.value', 'person.type', 'age.value', 'age.datatype', 'age.xml:lang' ],
      }));
      await expect(referencedValues.toArray()).resolves.toEqual([
        {
          'person.value': [ DF.literal('http://example.org/alice') ],
          'person.type': [ DF.literal('uri') ],
          'age.value': [ DF.literal('30') ],
          'age.datatype': [ DF.literal('http://www.w3.org/2001/XMLSchema#integer') ],
        },
        {
          'person.value': [ DF.literal('b0') ],
          'person.type': [ DF.literal('bnode') ],
          'age.value': [ DF.literal('Bob') ],
          'age.xml:lang': [ DF.literal('en') ],
        },
        { 'person.value': [ DF.literal('http://example.org/carol') ], 'person.type': [ DF.literal('uri') ]},
      ]);
    });

    it('should give the values of SPARQL CSV results', async() => {
      const { referencedValues } = await actor.run(createAction({
        referenceFormulation: `${FORMATS}SPARQL_Results_CSV`,
        references: [ 'person', 'age' ],
      }));
      await expect(referencedValues.toArray()).resolves.toEqual([
        { person: [ DF.literal('http://example.org/alice') ], age: [ DF.literal('30') ]},
        { person: [ DF.literal('_:b0') ], age: [ DF.literal('Bob') ]},
        { person: [ DF.literal('http://example.org/carol') ]},
      ]);
    });

    it.each([
      [ 'CSV', 'person' ],
      [ 'JSON', 'person.value' ],
    ])('should reject the value of a triple term in SPARQL %s results', async(format, reference) => {
      const iri = DF.namedNode('http://example.org/a');
      solutions = [[ DF.quad(iri, iri, iri) ]];
      const { referencedValues } = await actor.run(createAction({
        referenceFormulation: `${FORMATS}SPARQL_Results_${format}`,
        references: [ reference ],
      }));
      await expect(referencedValues.toArray()).rejects
        .toThrow('A reference selected a triple term, which has no value as string');
    });

    it.each([ 'person', 'person.label', 'name.value' ])(
      'should reject the reference %s in SPARQL JSON results, before querying',
      async(reference) => {
        await expect(actor.run(createAction({ references: [ reference ]}))).rejects.toThrow(`The reference '${
          reference}' is no field of a variable in SPARQL JSON results, such as name.value, of the variables [person, age]`);
        expect(mediateQuerySourceIdentify).not.toHaveBeenCalled();
      },
    );

    it('should reject a reference to a variable that the query does not bind in SPARQL CSV results', async() => {
      await expect(actor.run(createAction({
        referenceFormulation: `${FORMATS}SPARQL_Results_CSV`,
        references: [ '?person' ],
      }))).rejects.toThrow(`The SPARQL query has no variable '?person', only [person, age]`);
    });

    it('should reject a query that is no SELECT query', async() => {
      operation = AF.createAsk(pattern);
      await expect(actor.run(createAction())).rejects.toThrow('The SPARQL query of people.ttl is no SELECT query');
    });

    it('should reject a source without a query as iterator', async() => {
      await expect(actor.run(createAction({ iterator: undefined }))).rejects
        .toThrow('The SPARQL results of people.ttl need a query as iterator');
    });
  });
});
