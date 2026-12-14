import type { MediatorQueryOperation } from '@comunica/bus-query-operation';
import type { MediatorQueryParse } from '@comunica/bus-query-parse';
import type {
  IActionQuerySourceIdentify,
  IActorQuerySourceIdentifyOutput,
  MediatorQuerySourceIdentify,
} from '@comunica/bus-query-source-identify';
import { ActorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import { KeysInitQuery, KeysQueryOperation } from '@comunica/context-entries';
import { ActionContext, ActionContextKey, Bus } from '@comunica/core';
import type { FragmentSelectorShape, IActionContext, IQuerySource } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import type { IQuerySourceUnidentifiedLogicalSource } from '@comunica/utils-mapping';
import { RmlAlgebra } from '@comunica/utils-mapping';
import { DataFactory } from 'rdf-data-factory';
import { ActorQuerySourceIdentifyLogicalSourceSparql } from '../lib/ActorQuerySourceIdentifyLogicalSourceSparql';
import { QuerySourceLogicalSourceSparql } from '../lib/QuerySourceLogicalSourceSparql';
import '@comunica/utils-jest';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
const FORMATS = 'http://www.w3.org/ns/formats/';
const KEY = new ActionContextKey<string>('key');

describe('ActorQuerySourceIdentifyLogicalSourceSparql', () => {
  const pattern = AF.createPattern(DF.variable('person'), DF.namedNode('ex:age'), DF.variable('age'));
  const selectorShape: FragmentSelectorShape = { type: 'operation', operation: { operationType: 'wildcard' }};
  const querySource = <IQuerySource> <unknown> {
    referenceValue: 'people.ttl',
    getSelectorShape: async() => selectorShape,
  };
  let query: Algebra.Operation;
  let actor: ActorQuerySourceIdentifyLogicalSourceSparql;
  let context: IActionContext;
  let mediateQueryParse: jest.Mock;
  let mediateQuerySourceIdentify: jest.Mock<Promise<IActorQuerySourceIdentifyOutput>, [IActionQuerySourceIdentify]>;
  let logicalSource: IQuerySourceUnidentifiedLogicalSource;

  beforeEach(() => {
    query = AF.createProject(pattern, [ DF.variable('person'), DF.variable('age') ]);
    mediateQueryParse = jest.fn(async() => ({ operation: query }));
    mediateQuerySourceIdentify = jest.fn<Promise<IActorQuerySourceIdentifyOutput>, [IActionQuerySourceIdentify]>(
      async({ querySourceUnidentified: { context: sourceContext }}) => ({
        querySource: { source: querySource, context: sourceContext },
      }),
    );
    actor = new ActorQuerySourceIdentifyLogicalSourceSparql({
      name: 'actor',
      bus: new Bus({ name: 'bus' }),
      mediatorQueryParse: <MediatorQueryParse> <unknown> { mediate: mediateQueryParse },
      mediatorQuerySourceIdentify: <MediatorQuerySourceIdentify> <unknown> { mediate: mediateQuerySourceIdentify },
      mediatorQueryOperation: <MediatorQueryOperation> <unknown> { mediate: jest.fn() },
    });
    context = new ActionContext({ [KeysInitQuery.dataFactory.name]: DF });
    logicalSource = {
      type: 'logicalSource',
      sourceType: RmlAlgebra.SourceTypes.DOCUMENT,
      value: 'people.ttl',
      referenceFormulation: `${FORMATS}SPARQL_Results_JSON`,
      iterator: 'SELECT ?person ?age WHERE { ?person <ex:age> ?age }',
    };
  });

  it('should be an ActorQuerySourceIdentify', () => {
    expect(actor).toBeInstanceOf(ActorQuerySourceIdentify);
  });

  describe('test', () => {
    it.each([ 'CSV', 'JSON' ])('should pass on logical sources of SPARQL %s results', async(format) => {
      const querySourceUnidentified: IQuerySourceUnidentifiedLogicalSource =
        { ...logicalSource, referenceFormulation: `${FORMATS}SPARQL_Results_${format}` };
      const result = await actor.test({ querySourceUnidentified, context });
      expect(result).toPassTestVoid();
      expect(result.getSideData()).toBe(querySourceUnidentified);
    });

    it('should fail on other reference formulations and query sources', async() => {
      const message = `actor requires a logical source with the reference formulation ${
        FORMATS}SPARQL_Results_CSV or ${FORMATS}SPARQL_Results_JSON.`;
      const csvLogicalSource: IQuerySourceUnidentifiedLogicalSource =
        { ...logicalSource, referenceFormulation: 'http://w3id.org/rml/CSV' };
      await expect(actor.test({ querySourceUnidentified: csvLogicalSource, context })).resolves.toFailTest(message);
      await expect(actor.test({ querySourceUnidentified: { type: 'sparql', value: 'people.ttl' }, context }))
        .resolves.toFailTest(message);
    });

    it('should fail on other source types than documents and SPARQL endpoints', async() => {
      const databaseLogicalSource: IQuerySourceUnidentifiedLogicalSource = { ...logicalSource, sourceType: 'database' };
      await expect(actor.test({ querySourceUnidentified: databaseLogicalSource, context }))
        .resolves.toFailTest('actor does not support source type database, only document and sparqlEndpoint.');
    });
  });

  describe('run', () => {
    it('should identify a document as a file, of which the query is over the default graph alone', async() => {
      const sourceContext = new ActionContext({ [KEY.name]: 'value' });
      logicalSource.context = sourceContext;
      const { querySource: logicalSourceWrapper } = await actor
        .run({ querySourceUnidentified: logicalSource, context }, logicalSource);

      const [{ query: iterator, context: parseContext }] = mediateQueryParse.mock.calls[0];
      expect(iterator).toBe(logicalSource.iterator);
      expect(parseContext.get(KEY)).toBe('value');
      const [{ querySourceUnidentified, context: identifyContext }] = mediateQuerySourceIdentify.mock.calls[0];
      expect(querySourceUnidentified).toMatchObject({ value: 'people.ttl', type: 'file' });
      expect(querySourceUnidentified.context!.get(KEY)).toBe('value');
      expect(querySourceUnidentified.context!.get(KeysQueryOperation.unionDefaultGraph)).toBe(false);
      expect(identifyContext.get(KEY)).toBe('value');

      expect(logicalSourceWrapper.context).toBe(sourceContext);
      const source = <QuerySourceLogicalSourceSparql> logicalSourceWrapper.source;
      expect(source).toBeInstanceOf(QuerySourceLogicalSourceSparql);
      expect(source).toMatchObject({
        referenceValue: 'people.ttl',
        referenceFormulation: `${FORMATS}SPARQL_Results_JSON`,
        selectorShape,
      });
    });

    it('should identify an endpoint as a SPARQL endpoint', async() => {
      logicalSource.sourceType = RmlAlgebra.SourceTypes.SPARQL_ENDPOINT;
      await actor.run({ querySourceUnidentified: logicalSource, context }, logicalSource);
      const [{ querySourceUnidentified }] = mediateQuerySourceIdentify.mock.calls[0];
      expect(querySourceUnidentified).toMatchObject({ value: 'people.ttl', type: 'sparql' });
    });

    it('should identify the source of the query as its only source', async() => {
      const querySourceAlone = await actor.identifyQuerySource('http://example.org/sparql', 'sparql', undefined, context);
      expect(querySourceAlone.source).toBe(querySource);
      expect(querySourceAlone.context!.get(KeysQueryOperation.querySources)).toEqual([ querySourceAlone ]);
      expect(querySourceAlone.context!.get(KeysQueryOperation.unionDefaultGraph)).toBe(false);
    });

    it('should reject a logical source without query', async() => {
      delete logicalSource.iterator;
      await expect(actor.run({ querySourceUnidentified: logicalSource, context }, logicalSource))
        .rejects.toThrow('The SPARQL results of people.ttl need a query as iterator');
    });

    it('should reject a query that is no SELECT query', async() => {
      query = AF.createAsk(pattern);
      await expect(actor.run({ querySourceUnidentified: logicalSource, context }, logicalSource))
        .rejects.toThrow('The SPARQL query of people.ttl is no SELECT query');
    });
  });
});
