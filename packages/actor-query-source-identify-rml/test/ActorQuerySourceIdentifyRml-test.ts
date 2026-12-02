import { ActorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import { KeysDereference, KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { KeysQueryParseMapping } from '@comunica/utils-mapping';
import { DataFactory } from 'rdf-data-factory';
import { Readable } from 'readable-stream';
import { ActorQuerySourceIdentifyRml } from '../lib/ActorQuerySourceIdentifyRml';
import { QuerySourceRml } from '../lib/QuerySourceRml';
import '@comunica/utils-jest';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);

describe('ActorQuerySourceIdentifyRml', () => {
  const constructs = [ 'a', 'b' ].map(localName => AF.createConstruct(
    AF.createNop(),
    [ AF.createPattern(DF.namedNode(`ex:${localName}`), DF.namedNode('ex:p'), DF.namedNode('ex:o')) ],
  ));

  let actor: ActorQuerySourceIdentifyRml;
  let context: IActionContext;
  let mediatorDereference: any;
  let mediatorQueryParse: any;
  let mediatorQueryOperation: any;

  beforeEach(() => {
    mediatorDereference = {
      mediate: jest.fn(async() => ({
        data: Readable.from([ 'the ', 'mapping' ]),
        url: 'http://example.org/mappings/mapping.ttl',
        mediaType: 'application/trig',
      })),
    };
    mediatorQueryParse = {
      mediate: jest.fn(async() => ({ operation: AF.createDistinct(AF.createUnion(constructs)) })),
    };
    mediatorQueryOperation = {};
    actor = new ActorQuerySourceIdentifyRml({
      name: 'actor',
      bus: new Bus({ name: 'bus' }),
      mediatorDereference,
      mediatorQueryParse,
      mediatorQueryOperation,
    });
    context = new ActionContext({
      [KeysInitQuery.dataFactory.name]: DF,
      [KeysInitQuery.baseIRI.name]: 'http://example.org/query/',
    });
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
    const { querySource } = await actor
      .run({ querySourceUnidentified: { type: 'rml', value: 'mapping.ttl' }, context });
    expect(querySource.source).toBeInstanceOf(QuerySourceRml);
    expect(querySource.source).toMatchObject({
      referenceValue: 'mapping.ttl',
      viewDefinitions: constructs,
      dataFactory: DF,
      mediatorQueryOperation,
    });
    expect(querySource.context).toBeUndefined();
    expect(mediatorDereference.mediate).toHaveBeenCalledWith({ url: 'mapping.ttl', context });
    expect(mediatorQueryParse.mediate).toHaveBeenCalledWith({
      query: 'the mapping',
      queryFormat: { language: 'rml', version: '1.0' },
      baseIRI: 'http://example.org/mappings/mapping.ttl',
      // Only the logical sources of a mapping that is a local file can be local files
      context: context
        .set(KeysQueryParseMapping.mappingDirectory, 'http://example.org/mappings/')
        .set(KeysQueryParseMapping.mappingMediaType, 'application/trig')
        .set(KeysDereference.blockFileAccess, true),
    });
  });

  it('should parse a mapping with the context of its source', async() => {
    mediatorDereference.mediate.mockResolvedValue({ data: Readable.from([]), url: 'file:///mappings/mapping.ttl' });
    const sourceContext = new ActionContext({
      [KeysInitQuery.baseIRI.name]: 'http://example.org/base/',
      [KeysQueryParseMapping.mappingDirectory.name]: 'file:///data/',
    });
    const { querySource } = await actor
      .run({ querySourceUnidentified: { type: 'rml', value: 'mapping.ttl', context: sourceContext }, context });
    expect(querySource.context).toBe(sourceContext);
    expect(mediatorQueryParse.mediate).toHaveBeenCalledWith(expect.objectContaining({
      baseIRI: 'http://example.org/base/',
      context: context.merge(sourceContext),
    }));
    expect(mediatorQueryParse.mediate.mock.calls[0][0].context.has(KeysDereference.blockFileAccess)).toBe(false);
  });
});
