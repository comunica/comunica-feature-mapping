import type { MediatorQueryOperation } from '@comunica/bus-query-operation';
import type { MediatorQueryParse } from '@comunica/bus-query-parse';
import type {
  IActionQuerySourceIdentify,
  IActorQuerySourceIdentifyOutput,
  MediatorQuerySourceIdentify,
} from '@comunica/bus-query-source-identify';
import { ActorQuerySourceIdentifyLogicalSource } from '@comunica/bus-query-source-identify-logical-source';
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

  it('should be an ActorQuerySourceIdentifyLogicalSource', () => {
    expect(actor).toBeInstanceOf(ActorQuerySourceIdentifyLogicalSource);
  });

  describe('test', () => {
    it.each([
      [ 'SPARQL CSV results', RmlAlgebra.SourceTypes.DOCUMENT, `${FORMATS}SPARQL_Results_CSV` ],
      [ 'SPARQL JSON results', RmlAlgebra.SourceTypes.SPARQL_ENDPOINT, `${FORMATS}SPARQL_Results_JSON` ],
    ])('should pass on logical sources of %s of a %s', async(_, sourceType, referenceFormulation) => {
      await expect(actor.test({ logicalSource: { ...logicalSource, sourceType, referenceFormulation }, context }))
        .resolves.toPassTestVoid();
    });

    it('should fail on other reference formulations', async() => {
      await expect(actor.test({
        logicalSource: { ...logicalSource, referenceFormulation: 'http://w3id.org/rml/CSV' },
        context,
      })).resolves.toFailTest(`actor only supports the reference formulations ${FORMATS}SPARQL_Results_CSV, ${
        FORMATS}SPARQL_Results_JSON, not http://w3id.org/rml/CSV`);
    });

    it('should fail on other source types than documents and SPARQL endpoints', async() => {
      await expect(actor.test({ logicalSource: { ...logicalSource, sourceType: 'database' }, context }))
        .resolves.toFailTest('actor only supports the source types document, sparqlEndpoint, not database');
    });
  });

  describe('run', () => {
    it('should identify a document as a file, of which the query is over the default graph alone', async() => {
      const sourceContext = new ActionContext({ [KEY.name]: 'value' });
      logicalSource.context = sourceContext;
      const { source } = await actor.run({ logicalSource, context });

      const [{ query: iterator, context: parseContext }] = mediateQueryParse.mock.calls[0];
      expect(iterator).toBe(logicalSource.iterator);
      expect(parseContext.get(KEY)).toBe('value');
      const [{ querySourceUnidentified, context: identifyContext }] = mediateQuerySourceIdentify.mock.calls[0];
      expect(querySourceUnidentified).toMatchObject({ value: 'people.ttl', type: 'file' });
      expect(querySourceUnidentified.context!.get(KEY)).toBe('value');
      expect(querySourceUnidentified.context!.get(KeysQueryOperation.unionDefaultGraph)).toBe(false);
      expect(identifyContext.get(KEY)).toBe('value');

      expect(source).toBeInstanceOf(QuerySourceLogicalSourceSparql);
      expect(source).toMatchObject({
        referenceValue: 'people.ttl',
        referenceFormulation: `${FORMATS}SPARQL_Results_JSON`,
        selectorShape,
      });
    });

    it('should identify an endpoint as a SPARQL endpoint', async() => {
      logicalSource.sourceType = RmlAlgebra.SourceTypes.SPARQL_ENDPOINT;
      await actor.run({ logicalSource, context });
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
      await expect(actor.run({ logicalSource, context }))
        .rejects.toThrow('The SPARQL results of people.ttl need a query as iterator');
    });

    it('should reject a query that is no SELECT query', async() => {
      query = AF.createAsk(pattern);
      await expect(actor.run({ logicalSource, context }))
        .rejects.toThrow('The SPARQL query of people.ttl is no SELECT query');
    });
  });
});
