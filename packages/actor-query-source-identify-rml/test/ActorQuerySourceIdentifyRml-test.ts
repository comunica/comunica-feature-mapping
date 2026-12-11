import type { IActionDereference, IActorDereferenceOutput, MediatorDereference } from '@comunica/bus-dereference';
import type { MediatorQueryOperation } from '@comunica/bus-query-operation';
import type { IActionQueryParse, IActorQueryParseOutput, MediatorQueryParse } from '@comunica/bus-query-parse';
import { ActorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import { KeysDereference, KeysHttp, KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { KeysQueryParseMapping, MappingAlgebraFactory, mapMappingSources } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { Store } from 'n3';
import { DataFactory } from 'rdf-data-factory';
import { Readable } from 'readable-stream';
import { ActorQuerySourceIdentifyRml } from '../lib/ActorQuerySourceIdentifyRml';
import { QuerySourceRml } from '../lib/QuerySourceRml';
import type { IQuerySourceUnidentifiedRml } from '../lib/QuerySourceUnidentifiedRml';
import '@comunica/utils-jest';

const DF = new DataFactory();
const AF = new MappingAlgebraFactory(DF);
const MAPPING = '<http://example.org/PersonMap> a <http://w3id.org/rml/TriplesMap> .';

describe('ActorQuerySourceIdentifyRml', () => {
  let actor: ActorQuerySourceIdentifyRml;
  let context: IActionContext;
  let mediateDereference: jest.Mock<Promise<IActorDereferenceOutput>, [IActionDereference]>;
  let mediateQueryParse: jest.Mock<Promise<IActorQueryParseOutput>, [IActionQueryParse]>;
  let mediatorQueryOperation: Pick<MediatorQueryOperation, 'mediate'>;

  /**
   * Create the output of fetching the test mapping.
   * @param url The URL that the mapping was fetched from.
   * @param mediaType The media type that the mapping was fetched with, if any.
   * @return The mapping, and its URL.
   */
  function createMappingOutput(url: string, mediaType?: string): IActorDereferenceOutput {
    return { data: Readable.from([ MAPPING ]), url, mediaType, exists: true, requestTime: 0, status: 200 };
  }

  /**
   * Create a construct of a quad per record of a logical source.
   * @param action The action that parses the mapping.
   * @param path The path of the logical source in the mapping directory.
   * @param graph The graph of the quad.
   * @return The construct.
   */
  function createConstruct(action: IActionQueryParse, path: string, graph: RDF.Term = DF.defaultGraph()):
  Algebra.Construct {
    const sourceUrl = `${action.context.getSafe(KeysQueryParseMapping.mappingDirectory)}${path}`;
    const references = [{ variable: DF.variable('s'), reference: 'id' }];
    return AF.createConstruct(
      AF.createMappingSource({ sourceUrl, referenceFormulation: 'ex:CSV' }, references),
      [ AF.createPattern(DF.variable('s'), DF.namedNode('ex:p'), DF.namedNode('ex:o'), graph) ],
    );
  }

  /**
   * Identify a mapping, and get its view.
   * @param options The options of the source of the mapping.
   * @return The view, the context that its mapping was parsed with, and the logical sources that its SOURCE
   * operations name, with the context to read each with, by descending URL.
   */
  async function identifyView(options: Partial<IQuerySourceUnidentifiedRml> = {}): Promise<{
    view: QuerySourceRml;
    parseContext: IActionContext;
    logicalSources: { value: string; context?: IActionContext }[];
  }> {
    const querySourceUnidentified: IQuerySourceUnidentifiedRml = { type: 'rml', value: 'mapping.ttl', ...options };
    const { querySource } = await actor.run({ querySourceUnidentified, context }, querySourceUnidentified);
    const view = querySource.source;
    if (!(view instanceof QuerySourceRml)) {
      throw new TypeError(`Expected a view, but got ${view.toString()}`);
    }
    expect(view).toMatchObject({ referenceValue: 'mapping.ttl', dataFactory: DF, mediatorQueryOperation });
    expect(querySource.context).toBe(options.context);

    const contexts = new Map<string, IActionContext | undefined>();
    for (const { body } of view.viewDefinitions) {
      mapMappingSources(body, (mappingSource) => {
        contexts.set(mappingSource.sourceUrl, mappingSource.metadata?.sourceContext);
        return mappingSource;
      });
    }
    const logicalSources = [ ...contexts ]
      .map(([ value, sourceContext ]) => ({ value, context: sourceContext }))
      .sort((left, right) => right.value.localeCompare(left.value));

    return { view, parseContext: mediateQueryParse.mock.calls.at(-1)![0].context, logicalSources };
  }

  beforeEach(() => {
    mediateDereference = jest.fn<Promise<IActorDereferenceOutput>, [IActionDereference]>(
      async() => createMappingOutput('http://example.org/mappings/mapping.ttl'),
    );
    // A parser that gives the distinct quads of two constructs, of which the logical sources are in the mapping
    // directory
    mediateQueryParse = jest.fn<Promise<IActorQueryParseOutput>, [IActionQueryParse]>(async action => ({
      operation: AF.createDistinct(AF.createUnion([
        createConstruct(action, 'people.csv'),
        createConstruct(action, 'cities.csv', DF.variable('g')),
      ])),
    }));
    const mediatorDereference: Pick<MediatorDereference, 'mediate'> = { mediate: mediateDereference };
    const mediatorQueryParse: Pick<MediatorQueryParse, 'mediate'> = { mediate: mediateQueryParse };
    mediatorQueryOperation = { mediate: jest.fn() };

    actor = new ActorQuerySourceIdentifyRml({
      name: 'actor',
      bus: new Bus({ name: 'bus' }),
      mediatorDereference: <MediatorDereference> mediatorDereference,
      mediatorQueryParse: <MediatorQueryParse> mediatorQueryParse,
      mediatorQueryOperation: <MediatorQueryOperation> mediatorQueryOperation,
      mediaMappings: { ttl: 'text/turtle', trig: 'application/trig' },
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

  it('should identify a mapping as the set of quads that the constructs of its parsed operation define', async() => {
    const { view, parseContext, logicalSources } = await identifyView();
    expect(mediateDereference).toHaveBeenCalledWith({ url: 'mapping.ttl', context });
    // The mapping is parsed as a query in the language rml, with its URL as the base IRI of its own relative IRIs
    expect(mediateQueryParse).toHaveBeenCalledWith({
      query: MAPPING,
      queryFormat: { language: 'rml', version: '1.0' },
      baseIRI: 'http://example.org/mappings/mapping.ttl',
      context: parseContext,
    });

    // A view definition per quad of a template
    expect(view.viewDefinitions.map(({ head }) => head.graph.termType)).toEqual([ 'DefaultGraph', 'Variable' ]);
    // The paths of sources are resolved against the directory of the mapping
    expect(parseContext.get(KeysQueryParseMapping.mappingDirectory)).toBe('http://example.org/mappings/');
    expect(logicalSources.map(({ value }) => value))
      .toEqual([ 'http://example.org/mappings/people.csv', 'http://example.org/mappings/cities.csv' ]);
  });

  it('should have the mapping parsed in the media type it was fetched with, or else that of its extension', async() => {
    const { parseContext: extensionContext } = await identifyView();
    expect(extensionContext.get(KeysQueryParseMapping.mappingMediaType)).toBe('text/turtle');

    mediateDereference.mockResolvedValue(createMappingOutput('http://example.org/mapping.ttl', 'application/ld+json'));
    const { parseContext } = await identifyView();
    expect(parseContext.get(KeysQueryParseMapping.mappingMediaType)).toBe('application/ld+json');

    // Without either, the parser decides
    mediateDereference.mockResolvedValue(createMappingOutput('http://example.org/mapping'));
    const { parseContext: defaultContext } = await identifyView();
    expect(defaultContext.has(KeysQueryParseMapping.mappingMediaType)).toBe(false);
  });

  it('should give the outermost constructs of an operation', () => {
    const construct = AF.createConstruct(AF.createValues([], [{}]), []);
    const nested = AF.createConstruct(AF.createProject(construct, []), []);
    expect(ActorQuerySourceIdentifyRml.getConstructs(AF.createDistinct(AF.createUnion([ construct, nested ]))))
      .toEqual([ construct, nested ]);
    expect(ActorQuerySourceIdentifyRml.getConstructs(construct)).toEqual([ construct ]);
    expect(ActorQuerySourceIdentifyRml.getConstructs(AF.createValues([], []))).toEqual([]);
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
    mediateDereference.mockResolvedValue(createMappingOutput(url));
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

  it('should read the SOURCE operations of one logical source with one context', async() => {
    mediateQueryParse.mockImplementation(async action => ({
      operation: AF.createUnion([ createConstruct(action, 'people.csv'), createConstruct(action, 'people.csv') ]),
    }));
    const { view } = await identifyView();
    const sourceContexts = view.viewDefinitions.map(({ body }) => {
      let sourceContext: IActionContext | undefined;
      mapMappingSources(body, (mappingSource) => {
        sourceContext = mappingSource.metadata?.sourceContext;
        return mappingSource;
      });
      return sourceContext;
    });
    expect(sourceContexts).toHaveLength(2);
    expect(sourceContexts[0]).toBeDefined();
    expect(sourceContexts[0]).toBe(sourceContexts[1]);
  });

  it('should fetch a mapping with the context of its source, which does not change how it is read', async() => {
    const sourceContext = credentials.set(KeysQueryParseMapping.mappingDirectory, 'http://example.org/ignored/');
    const { logicalSources } = await identifyView({ context: sourceContext });
    expect(mediateDereference).toHaveBeenCalledWith({ url: 'mapping.ttl', context: context.merge(sourceContext) });
    expect(logicalSources[0].value).toBe('http://example.org/mappings/people.csv');
  });

  it('should have the mapping parsed with the base IRI of the source, and not that of the query', async() => {
    context = context.set(KeysInitQuery.baseIRI, 'http://query.org/');
    // Without a base IRI, generated relative IRIs follow the default base IRI
    const { parseContext } = await identifyView();
    expect(parseContext.has(KeysInitQuery.baseIRI)).toBe(false);

    const { parseContext: baseContext } = await identifyView({ baseIRI: 'http://base.org/' });
    expect(baseContext.get(KeysInitQuery.baseIRI)).toBe('http://base.org/');
  });

  it('should scope generated blank nodes by the URL of the mapping, or by the scope of the source', async() => {
    const { parseContext } = await identifyView();
    expect(parseContext.get(KeysQueryParseMapping.blankNodeScope)).toBe('http://example.org/mappings/mapping.ttl');

    const { parseContext: scopedContext } = await identifyView({ blankNodeScope: 'scope' });
    expect(scopedContext.get(KeysQueryParseMapping.blankNodeScope)).toBe('scope');
  });
});
