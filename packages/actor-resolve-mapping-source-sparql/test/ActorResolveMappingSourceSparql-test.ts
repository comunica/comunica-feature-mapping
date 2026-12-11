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
  const operation = AF.createProject(pattern, [ person, age ]);
  let actor: ActorResolveMappingSourceSparql;
  let context: IActionContext;
  let selectorShape: FragmentSelectorShape;
  let solutions: RDF.Term[][];
  let mediateQuerySourceIdentify: jest.Mock;
  let mediateQueryOperation: jest.Mock<Promise<IQueryOperationResult>>;
  const querySource = <IQuerySource> <unknown> { getSelectorShape: async() => selectorShape };

  beforeEach(() => {
    // A document only answers patterns
    selectorShape = { type: 'operation', operation: { operationType: 'type', type: AlgebraTypes.Types.PATTERN }};
    solutions = [
      [ DF.namedNode('http://example.org/alice'), DF.literal('30', XSD_INTEGER) ],
      [ DF.namedNode('http://example.org/bob') ],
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
      references: [ 'person', 'age' ],
      context,
      ...options,
    };
  }

  it('should be an ActorResolveMappingSource', () => {
    expect(actor).toBeInstanceOf(ActorResolveMappingSource);
  });

  describe('test', () => {
    it.each([ 'CSV', 'JSON', 'TSV', 'XML' ])('should pass on SPARQL %s results', async(format) => {
      await expect(actor.test(createAction({ referenceFormulation: `${FORMATS}SPARQL_Results_${format}` })))
        .resolves.toPassTestVoid();
    });

    it('should fail on other reference formulations', async() => {
      await expect(actor.test(createAction({ referenceFormulation: 'http://w3id.org/rml/CSV' }))).resolves
        .toFailTest(`actor only supports the reference formulations ${FORMATS}SPARQL_Results_CSV, ${
          FORMATS}SPARQL_Results_JSON, ${FORMATS}SPARQL_Results_TSV, ${FORMATS}SPARQL_Results_XML`);
    });
  });

  describe('run', () => {
    it('should query a document with its patterns, and give an IRI as string', async() => {
      const { referencedValues } = await actor.run(createAction());
      await expect(referencedValues.toArray()).resolves.toEqual([
        { person: [ DF.literal('http://example.org/alice') ], age: [ DF.literal('30', XSD_INTEGER) ]},
        { person: [ DF.literal('http://example.org/bob') ]},
      ]);
      const [{ querySourceUnidentified }] = <[IActionQuerySourceIdentify]> mediateQuerySourceIdentify.mock.calls[0];
      expect(querySourceUnidentified).toEqual({ value: 'people.ttl' });
      // Only the pattern is assigned, as the document does not answer the projection
      const [[{ operation: assigned }]] = <[[{ operation: Algebra.Project }]]> mediateQueryOperation.mock.calls;
      expect(getOperationSource(assigned)).toBeUndefined();
      expect(getOperationSource(assigned.input)).toEqual({ source: querySource });
    });

    it('should query a SPARQL endpoint with the whole query', async() => {
      selectorShape = { type: 'operation', operation: { operationType: 'wildcard' }};
      await actor.run(createAction({ sourceType: RmlAlgebra.SourceTypes.SPARQL_ENDPOINT }));
      const [{ querySourceUnidentified }] = <[IActionQuerySourceIdentify]> mediateQuerySourceIdentify.mock.calls[0];
      expect(querySourceUnidentified).toEqual({ value: 'people.ttl', type: 'sparql' });
      const [[{ operation: assigned, context: queryContext }]] =
        <[[{ operation: Algebra.Operation; context: IActionContext }]]> mediateQueryOperation.mock.calls;
      expect(getOperationSource(assigned)).toEqual({ source: querySource });
      // The query is over the endpoint alone
      expect(queryContext.get(KeysQueryOperation.querySources)).toEqual([{ source: querySource }]);
    });

    it('should give literals without datatype in SPARQL CSV results', async() => {
      const { referencedValues } = await actor.run(createAction({
        referenceFormulation: `${FORMATS}SPARQL_Results_CSV`,
        references: [ 'age' ],
      }));
      await expect(referencedValues.toArray()).resolves.toEqual([{ age: [ DF.literal('30') ]}, {}]);
    });

    it('should reject a referenced blank node', async() => {
      solutions = [[ DF.blankNode('b0') ]];
      const { referencedValues } = await actor.run(createAction());
      await expect(referencedValues.toArray()).rejects
        .toThrow('A reference selected a blank node or triple term, which has no value outside the results');
    });

    it('should reject a reference to a variable that the query does not bind, before querying', async() => {
      await expect(actor.run(createAction({ references: [ '?person' ]}))).rejects
        .toThrow(`The SPARQL query has no variable '?person', only [person, age]`);
      expect(mediateQuerySourceIdentify).not.toHaveBeenCalled();
    });

    it('should reject a source without a query as iterator', async() => {
      await expect(actor.run(createAction({ iterator: undefined }))).rejects
        .toThrow('The SPARQL results of people.ttl need a query as iterator');
    });
  });
});
