import { ActorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import { KeysDereference, KeysHttp, KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { KeysQueryParseMapping } from '@comunica/utils-mapping';
import { getOperationSource } from '@comunica/utils-query-operation';
import { Parser } from 'n3';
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
  let mediatorDereferenceRdf: any;
  let mediatorQuerySourceIdentify: any;
  let mediatorQueryOperation: any;

  /**
   * Identify a mapping, and get what its view is defined by.
   * @param options The options of the source of the mapping.
   * @return The construct operations of the view, and the logical source that each of them reads, sorted by URL.
   */
  async function identifyViewDefinitions(options: Partial<IQuerySourceUnidentifiedRml> = {}): Promise<{
    viewDefinitions: Algebra.Construct[];
    logicalSources: any[];
  }> {
    const querySourceUnidentified: IQuerySourceUnidentifiedRml = { type: 'rml', value: 'mapping.ttl', ...options };
    const { querySource } = await actor.run({ querySourceUnidentified, context });
    expect(querySource.source).toBeInstanceOf(QuerySourceRml);
    expect(querySource.source).toMatchObject({
      referenceValue: 'mapping.ttl',
      asVirtualBag: options.asVirtualBag ?? false,
      dataFactory: DF,
      mediatorQueryOperation,
    });
    expect(querySource.context).toBe(options.context);
    const { viewDefinitions } = <any> querySource.source;
    // The mapping source operation is the innermost input of each construct operation
    const logicalSources = viewDefinitions.map((operation: any) => {
      while (operation.input) {
        operation = operation.input;
      }
      return getOperationSource(operation);
    }).sort((left: any, right: any) => right.source.referenceValue.localeCompare(left.source.referenceValue));
    return { viewDefinitions, logicalSources };
  }

  beforeEach(() => {
    mediatorDereferenceRdf = {
      mediate: jest.fn(async() => ({ data: Readable.from(MAPPING), url: 'http://example.org/mappings/mapping.ttl' })),
    };
    // An identified logical source is only described by what it was identified from
    mediatorQuerySourceIdentify = {
      mediate: jest.fn(async({ querySourceUnidentified: { value, context: sourceContext }}: any) =>
        ({ querySource: { source: { referenceValue: value }, context: sourceContext }})),
    };
    mediatorQueryOperation = {};
    actor = new ActorQuerySourceIdentifyRml({
      name: 'actor',
      bus: new Bus({ name: 'bus' }),
      mediatorDereferenceRdf,
      mediatorQuerySourceIdentify,
      mediatorQueryOperation,
    });
    context = new ActionContext({ [KeysInitQuery.dataFactory.name]: DF });
  });

  it('should be an ActorQuerySourceIdentify', () => {
    expect(actor).toBeInstanceOf(ActorQuerySourceIdentify);
  });

  it('should test on RML mappings', async() => {
    await expect(actor.test({ querySourceUnidentified: { type: 'rml', value: 'mapping.ttl' }, context }))
      .resolves.toPassTestVoid();
  });

  it('should not test on other query sources', async() => {
    const message = 'actor requires a query source of type rml with the URL of a mapping as value.';
    await expect(actor.test({ querySourceUnidentified: { value: 'mapping.ttl' }, context }))
      .resolves.toFailTest(message);
    await expect(actor.test({ querySourceUnidentified: { type: 'rml', value: <any> {}}, context }))
      .resolves.toFailTest(message);
  });

  it('should identify a mapping as the view that its construct operations define', async() => {
    const { viewDefinitions, logicalSources } = await identifyViewDefinitions();
    expect(mediatorDereferenceRdf.mediate).toHaveBeenCalledWith({ url: 'mapping.ttl', context });
    // Generated IRIs and the paths of sources are resolved against the URL of the mapping
    expect(viewDefinitions.map(({ template }) => template[0].object.value).sort())
      .toEqual([ 'http://example.org/b', 'http://example.org/c' ]);
    expect(JSON.stringify(viewDefinitions)).toContain('"value":"http://example.org/mappings/mapping.ttl"');
    expect(logicalSources.map(({ source }) => source.referenceValue))
      .toEqual([ 'http://example.org/mappings/people.csv', 'http://example.org/mappings/cities.csv' ]);
  });

  it('should keep the logical sources of a mapping that is fetched over HTTP from reading local files', async() => {
    const { logicalSources } = await identifyViewDefinitions();
    expect(logicalSources[0].context).toEqual(new ActionContext({ [KeysDereference.blockFileAccess.name]: true }));

    mediatorDereferenceRdf.mediate
      .mockResolvedValue({ data: Readable.from(MAPPING), url: 'file:///mappings/mapping.ttl' });
    const { logicalSources: localLogicalSources } = await identifyViewDefinitions();
    expect(localLogicalSources[0].source.referenceValue).toBe('file:///mappings/people.csv');
    expect(localLogicalSources[0].context).toBeUndefined();
  });

  it('should fetch a mapping with the context of its source', async() => {
    const sourceContext = new ActionContext({
      [KeysHttp.auth.name]: 'user:password',
      [KeysQueryParseMapping.mappingDirectory.name]: 'http://example.org/ignored/',
    });
    const { logicalSources } = await identifyViewDefinitions({ context: sourceContext });
    expect(mediatorDereferenceRdf.mediate)
      .toHaveBeenCalledWith({ url: 'mapping.ttl', context: context.merge(sourceContext) });
    expect(logicalSources[0].source.referenceValue).toBe('http://example.org/mappings/people.csv');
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
