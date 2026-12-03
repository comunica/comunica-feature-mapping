import type {
  IActionDereferenceRdf,
  IActorDereferenceRdfOutput,
  MediatorDereferenceRdf,
} from '@comunica/bus-dereference-rdf';
import type { MediatorQueryOperation } from '@comunica/bus-query-operation';
import type {
  IActionQuerySourceIdentify,
  IActorQuerySourceIdentifyOutput,
  MediatorQuerySourceIdentify,
} from '@comunica/bus-query-source-identify';
import { ActorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import { KeysDereference, KeysHttp, KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext, IQuerySource, QuerySourceUnidentifiedExpanded } from '@comunica/types';
import { KeysQueryParseMapping } from '@comunica/utils-mapping';
import { Parser, Store } from 'n3';
import { DataFactory } from 'rdf-data-factory';
import { Readable } from 'readable-stream';
import { ActorQuerySourceIdentifyRml } from '../lib/ActorQuerySourceIdentifyRml';
import { QuerySourceRml } from '../lib/QuerySourceRml';
import type { IQuerySourceUnidentifiedRml } from '../lib/QuerySourceUnidentifiedRml';
import type { IViewDefinition } from '../lib/unfold/ViewDefinition';
import '@comunica/utils-jest';

const DF = new DataFactory();
const MAPPING = new Parser({ factory: DF }).parse(`
@prefix rml: <http://w3id.org/rml/> .
<http://example.org/PersonMap>
  rml:logicalSource [ rml:source [ rml:root rml:MappingDirectory ; rml:path "people.csv" ] ] ;
  rml:subjectMap [ rml:template "person/{id}" ] ;
  rml:predicateObjectMap [ rml:predicate <http://example.org/a> ; rml:object <http://example.org/b> ] ;
  rml:predicateObjectMap [ rml:predicate <http://example.org/account> ;
    rml:objectMap [ rml:template "account {id}" ; rml:termType rml:BlankNode ] ] .
<http://example.org/CityMap>
  rml:logicalSource [ rml:source [ rml:root rml:MappingDirectory ; rml:path "cities.csv" ] ] ;
  rml:subject <http://example.org/city> ;
  rml:predicateObjectMap [ rml:predicate <http://example.org/a> ; rml:object <http://example.org/c> ] .`);

describe('ActorQuerySourceIdentifyRml', () => {
  let actor: ActorQuerySourceIdentifyRml;
  let context: IActionContext;
  let mediateDereferenceRdf: jest.Mock<Promise<IActorDereferenceRdfOutput>, [IActionDereferenceRdf]>;
  let mediateQuerySourceIdentify: jest.Mock<Promise<IActorQuerySourceIdentifyOutput>, [IActionQuerySourceIdentify]>;
  let mediatorQueryOperation: Pick<MediatorQueryOperation, 'mediate'>;

  /**
   * Create the output of fetching and parsing the test mapping.
   * @param url The URL that the mapping was fetched from.
   * @return The quads of the mapping, and its URL.
   */
  function createMappingOutput(url: string): IActorDereferenceRdfOutput {
    return { data: Readable.from(MAPPING), url, exists: true, requestTime: 0, status: 200 };
  }

  /**
   * Identify a mapping, and get what its view is defined by.
   * @param options The options of the source of the mapping.
   * @return The construct operations of the view, and the logical sources that were identified, by descending URL.
   */
  async function identifyViewDefinitions(options: Partial<IQuerySourceUnidentifiedRml> = {}): Promise<{
    viewDefinitions: IViewDefinition[];
    logicalSources: QuerySourceUnidentifiedExpanded[];
  }> {
    const querySourceUnidentified: IQuerySourceUnidentifiedRml = { type: 'rml', value: 'mapping.ttl', ...options };
    const { querySource } = await actor.run({ querySourceUnidentified, context }, querySourceUnidentified);
    expect(querySource.source).toBeInstanceOf(QuerySourceRml);
    expect(querySource.source).toMatchObject({
      referenceValue: 'mapping.ttl',
      asVirtualBag: options.asVirtualBag ?? false,
      dataFactory: DF,
      mediatorQueryOperation,
    });
    expect(querySource.context).toBe(options.context);
    const logicalSources = mediateQuerySourceIdentify.mock.calls
      .map(([ action ]) => action.querySourceUnidentified)
      .sort((left, right) => String(right.value).localeCompare(String(left.value)));
    return { viewDefinitions: (<QuerySourceRml> querySource.source).viewDefinitions, logicalSources };
  }

  beforeEach(() => {
    mediateDereferenceRdf = jest.fn<Promise<IActorDereferenceRdfOutput>, [IActionDereferenceRdf]>(
      async() => createMappingOutput('http://example.org/mappings/mapping.ttl'),
    );
    // An identified logical source is only described by its URL
    mediateQuerySourceIdentify = jest.fn<Promise<IActorQuerySourceIdentifyOutput>, [IActionQuerySourceIdentify]>(
      async({ querySourceUnidentified: { value, context: sourceContext }}) => {
        const source: Pick<IQuerySource, 'referenceValue'> = { referenceValue: String(value) };
        return { querySource: { source: <IQuerySource> source, context: sourceContext }};
      },
    );
    const mediatorDereferenceRdf: Pick<MediatorDereferenceRdf, 'mediate'> = { mediate: mediateDereferenceRdf };
    const mediatorQuerySourceIdentify: Pick<MediatorQuerySourceIdentify, 'mediate'> =
      { mediate: mediateQuerySourceIdentify };
    mediatorQueryOperation = { mediate: jest.fn() };
    actor = new ActorQuerySourceIdentifyRml({
      name: 'actor',
      bus: new Bus({ name: 'bus' }),
      mediatorDereferenceRdf: <MediatorDereferenceRdf> mediatorDereferenceRdf,
      mediatorQuerySourceIdentify: <MediatorQuerySourceIdentify> mediatorQuerySourceIdentify,
      mediatorQueryOperation: <MediatorQueryOperation> mediatorQueryOperation,
    });
    context = new ActionContext({ [KeysInitQuery.dataFactory.name]: DF });
  });

  it('should be an ActorQuerySourceIdentify', () => {
    expect(actor).toBeInstanceOf(ActorQuerySourceIdentify);
  });

  it('should test on RML mappings, and pass them on', async() => {
    const querySourceUnidentified: IQuerySourceUnidentifiedRml = { type: 'rml', value: 'mapping.ttl' };
    const result = await actor.test({ querySourceUnidentified, context });
    expect(result.isPassed()).toBe(true);
    expect(result.getSideData()).toBe(querySourceUnidentified);
  });

  it('should not test on other query sources', async() => {
    const message = 'actor requires a query source of type rml with the URL of a mapping as value.';
    await expect(actor.test({ querySourceUnidentified: { value: 'mapping.ttl' }, context }))
      .resolves.toFailTest(message);
    await expect(actor.test({ querySourceUnidentified: { type: 'rml', value: new Store() }, context }))
      .resolves.toFailTest(message);
  });

  it('should identify a mapping as the view that its construct operations define', async() => {
    const { viewDefinitions, logicalSources } = await identifyViewDefinitions();
    expect(mediateDereferenceRdf).toHaveBeenCalledWith({ url: 'mapping.ttl', context });
    // Generated IRIs and the paths of sources are resolved against the URL of the mapping
    // A view definition per quad of a template
    expect(viewDefinitions.map(({ head }) => head.predicate.value).sort())
      .toEqual([ 'http://example.org/a', 'http://example.org/a', 'http://example.org/account' ]);
    expect(JSON.stringify(viewDefinitions)).toContain('"value":"http://example.org/mappings/mapping.ttl"');
    expect(logicalSources.map(({ value }) => value))
      .toEqual([ 'http://example.org/mappings/people.csv', 'http://example.org/mappings/cities.csv' ]);
  });

  it.each([
    'http://example.org/mappings/mapping.ttl',
    'ftp://example.org/mappings/mapping.ttl',
  ])('should keep the logical sources of a mapping at %s from reading local files', async(url) => {
    mediateDereferenceRdf.mockResolvedValue(createMappingOutput(url));
    const { logicalSources } = await identifyViewDefinitions();
    expect(logicalSources[0].context).toEqual(new ActionContext({ [KeysDereference.blockFileAccess.name]: true }));
  });

  it('should let the logical sources of a mapping that is a local file read local files', async() => {
    mediateDereferenceRdf.mockResolvedValue(createMappingOutput('file:///mappings/mapping.ttl'));
    const { logicalSources } = await identifyViewDefinitions();
    expect(logicalSources[0].value).toBe('file:///mappings/people.csv');
    expect(logicalSources[0].context).toBeUndefined();
  });

  it('should fetch a mapping with the context of its source', async() => {
    const sourceContext = new ActionContext({
      [KeysHttp.auth.name]: 'user:password',
      [KeysQueryParseMapping.mappingDirectory.name]: 'http://example.org/ignored/',
    });
    const { logicalSources } = await identifyViewDefinitions({ context: sourceContext });
    expect(mediateDereferenceRdf).toHaveBeenCalledWith({ url: 'mapping.ttl', context: context.merge(sourceContext) });
    expect(logicalSources[0].value).toBe('http://example.org/mappings/people.csv');
    // The logical sources are read with the context of the mapping too
    expect(logicalSources[0].context).toEqual(sourceContext.set(KeysDereference.blockFileAccess, true));
  });

  it('should read the logical sources of a mapping that is a local file with the context of its source', async() => {
    mediateDereferenceRdf.mockResolvedValue(createMappingOutput('file:///mappings/mapping.ttl'));
    const sourceContext = new ActionContext({ [KeysHttp.auth.name]: 'user:password' });
    const { logicalSources } = await identifyViewDefinitions({ context: sourceContext });
    expect(logicalSources[0].context).toBe(sourceContext);
  });

  it('should resolve generated IRIs against the base IRI of the source', async() => {
    const { viewDefinitions } = await identifyViewDefinitions({ baseIRI: 'http://base.org/' });
    expect(JSON.stringify(viewDefinitions)).toContain('"value":"http://base.org/"');
    expect(JSON.stringify(viewDefinitions)).not.toContain('"value":"http://example.org/mappings/mapping.ttl"');
  });

  it('should scope generated blank nodes by the URL of the mapping, or by the scope of the source', async() => {
    const { viewDefinitions } = await identifyViewDefinitions();
    expect(JSON.stringify(viewDefinitions)).toContain('"39:http://example.org/mappings/mapping.ttl"');

    const { viewDefinitions: scopedViewDefinitions } = await identifyViewDefinitions({ blankNodeScope: 'scope' });
    expect(JSON.stringify(scopedViewDefinitions)).toContain('"5:scope"');
    expect(JSON.stringify(scopedViewDefinitions)).not.toContain('"39:http://example.org/mappings/mapping.ttl"');
  });

  it('should identify a mapping as a bag if the source says so', async() => {
    await expect(identifyViewDefinitions({ asVirtualBag: true })).resolves.toBeTruthy();
  });
});
