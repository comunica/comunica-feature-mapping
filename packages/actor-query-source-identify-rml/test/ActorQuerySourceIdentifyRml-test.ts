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
   * Identify a mapping, and get its view.
   * @param options The options of the source of the mapping.
   * @return The view, its serialization, and the logical sources that were identified, by descending URL.
   */
  async function identifyView(options: Partial<IQuerySourceUnidentifiedRml> = {}): Promise<{
    view: QuerySourceRml;
    serializedView: string;
    logicalSources: QuerySourceUnidentifiedExpanded[];
  }> {
    const querySourceUnidentified: IQuerySourceUnidentifiedRml = { type: 'rml', value: 'mapping.ttl', ...options };
    const { querySource } = await actor.run({ querySourceUnidentified, context }, querySourceUnidentified);
    const view = querySource.source;
    if (!(view instanceof QuerySourceRml)) {
      throw new TypeError(`Expected a view, but got ${view.toString()}`);
    }
    expect(view).toMatchObject({ referenceValue: 'mapping.ttl', dataFactory: DF, mediatorQueryOperation });
    expect(querySource.context).toBe(options.context);

    const logicalSources = mediateQuerySourceIdentify.mock.calls
      .map(([ action ]) => action.querySourceUnidentified)
      .sort((left, right) => String(right.value).localeCompare(String(left.value)));

    return { view, serializedView: JSON.stringify(view.viewDefinitions), logicalSources };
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
    expect(result).toPassTestVoid();
    expect(result.getSideData()).toBe(querySourceUnidentified);
  });

  it('should not test on other query sources', async() => {
    const message = 'actor requires a query source of type rml with the URL of a mapping as value.';
    await expect(actor.test({ querySourceUnidentified: { value: 'mapping.ttl' }, context }))
      .resolves.toFailTest(message);
    await expect(actor.test({ querySourceUnidentified: { type: 'rml', value: new Store() }, context }))
      .resolves.toFailTest(message);
  });

  it('should identify a mapping as the set of quads that its construct operations define', async() => {
    const { view, serializedView, logicalSources } = await identifyView();
    expect(mediateDereferenceRdf).toHaveBeenCalledWith({ url: 'mapping.ttl', context });

    // A view definition per quad of a template: one for the default graph and one for the other graphs, per
    // normalized triples map
    expect(view.viewDefinitions.map(({ head }) => head.graph.termType)).toEqual([
      'DefaultGraph',
      'Variable',
      'DefaultGraph',
      'Variable',
      'DefaultGraph',
      'Variable',
    ]);

    // Generated relative IRIs follow the default base IRI of RML-Core
    expect(serializedView).toContain('"value":"http://example.org/"');
    // The paths of sources are resolved against the directory of the mapping
    expect(logicalSources.map(({ value }) => value))
      .toEqual([ 'http://example.org/mappings/people.csv', 'http://example.org/mappings/cities.csv' ]);
  });

  const credentials = new ActionContext({ [KeysHttp.auth.name]: 'user:password' });
  const blockFileAccess = new ActionContext({ [KeysDereference.blockFileAccess.name]: true });
  it.each([
    [ 'http://example.org/mappings/mapping.ttl', undefined, blockFileAccess ],
    [ 'ftp://example.org/mappings/mapping.ttl', undefined, blockFileAccess ],
    [ 'file:///mappings/mapping.ttl', undefined, undefined ],
    [ 'http://example.org/mappings/mapping.ttl', credentials, credentials.merge(blockFileAccess) ],
    [ 'file:///mappings/mapping.ttl', credentials, credentials ],
  ])('should read the logical sources of a mapping at %s with the context of its source', async(
    url,
    sourceContext,
    logicalSourceContext,
  ) => {
    // Only a mapping that is a local file itself can make its logical sources read local files
    mediateDereferenceRdf.mockResolvedValue(createMappingOutput(url));
    const { logicalSources } = await identifyView({ context: sourceContext });
    expect(logicalSources[0].value).toBe(new URL('people.csv', url).href);
    expect(logicalSources[0].context).toEqual(logicalSourceContext);
  });

  it('should only read the logical sources of the origin of a remote mapping with the context of its source', () => {
    const remoteMapping = 'https://example.org/mappings/mapping.ttl';
    const getContext = (sourceUrl: string, mappingUrl = remoteMapping): IActionContext | undefined =>
      ActorQuerySourceIdentifyRml.getLogicalSourceContext(sourceUrl, mappingUrl, credentials);
    expect(getContext('https://example.org/data/people.csv')).toEqual(credentials.merge(blockFileAccess));
    // A mapping can not make this engine send the credentials of its source elsewhere
    for (const sourceUrl of [
      'https://other.org/people.csv',
      'http://example.org/people.csv',
      'https://example.org:8443/people.csv',
      'file:///data/people.csv',
      'people.csv',
    ]) {
      expect(getContext(sourceUrl)).toEqual(blockFileAccess);
    }
    // URLs without a host have no origin to share
    expect(getContext('urn:data:people', 'urn:mappings:mapping')).toEqual(blockFileAccess);
    // A mapping that is a local file is trusted
    expect(getContext('https://other.org/people.csv', 'file:///mappings/mapping.ttl')).toBe(credentials);
  });

  it('should fetch a mapping with the context of its source, which does not change how it is read', async() => {
    const sourceContext = credentials.set(KeysQueryParseMapping.mappingDirectory, 'http://example.org/ignored/');
    const { logicalSources } = await identifyView({ context: sourceContext });
    expect(mediateDereferenceRdf).toHaveBeenCalledWith({ url: 'mapping.ttl', context: context.merge(sourceContext) });
    expect(logicalSources[0].value).toBe('http://example.org/mappings/people.csv');
  });

  it('should prepend the base IRI of the source to generated relative IRIs', async() => {
    const { serializedView } = await identifyView({ baseIRI: 'http://base.org/' });
    expect(serializedView).toContain('"value":"http://base.org/"');
    expect(serializedView).not.toContain('"value":"http://example.org/"');
  });

  it('should not prepend the base IRI of the query to generated relative IRIs', async() => {
    context = context.set(KeysInitQuery.baseIRI, 'http://query.org/');
    const { serializedView } = await identifyView();
    expect(serializedView).toContain('"value":"http://example.org/"');
    expect(serializedView).not.toContain('"value":"http://query.org/"');
  });

  it('should scope generated blank nodes by the URL of the mapping, or by the scope of the source', async() => {
    const { serializedView } = await identifyView();
    expect(serializedView).toContain('"value":"http://example.org/mappings/mapping.ttl"');

    const { serializedView: scopedView } = await identifyView({ blankNodeScope: 'scope' });
    expect(scopedView).toContain('"value":"scope"');
    expect(scopedView).not.toContain('"value":"http://example.org/mappings/mapping.ttl"');
  });
});
