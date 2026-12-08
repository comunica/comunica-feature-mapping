import type {
  IActionQuerySourceIdentify,
  IActorQuerySourceIdentifyOutput,
  MediatorQuerySourceIdentify,
} from '@comunica/bus-query-source-identify';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext } from '@comunica/core';
import type { IActionContext, IQuerySource } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import type { IQuerySourceUnidentifiedLogicalSource } from '@comunica/utils-mapping';
import { KeysQueryParseMapping, MappingAlgebraFactory } from '@comunica/utils-mapping';
import { DataFactory } from 'rdf-data-factory';
import { identifyMappingSources } from '../lib/identifyMappingSources';

const DF = new DataFactory();
const AF = new MappingAlgebraFactory(DF);
const JSONPATH = 'http://w3id.org/rml/JSONPath';

describe('identifyMappingSources', () => {
  let mediateQuerySourceIdentify: jest.Mock<Promise<IActorQuerySourceIdentifyOutput>, [IActionQuerySourceIdentify]>;
  let mediatorQuerySourceIdentify: MediatorQuerySourceIdentify;
  let context: IActionContext;

  /**
   * Create a construct over a SOURCE operation.
   * @param iterator The iterator of its logical source, which reads people.json.
   * @return The construct.
   */
  function createConstruct(iterator: string): Algebra.Construct {
    const source = AF.createMappingSource({ sourceUrl: 'people.json', referenceFormulation: JSONPATH, iterator }, []);
    return AF.createConstruct(AF.createProject(source, []), []);
  }

  beforeEach(() => {
    // An identified logical source is only described by what it was identified from
    mediateQuerySourceIdentify = jest.fn<Promise<IActorQuerySourceIdentifyOutput>, [IActionQuerySourceIdentify]>(
      async(action) => {
        const { value, referenceFormulation } = <IQuerySourceUnidentifiedLogicalSource> action.querySourceUnidentified;
        return { querySource: { source: <IQuerySource> <unknown> { referenceValue: value, referenceFormulation }}};
      },
    );
    mediatorQuerySourceIdentify = <MediatorQuerySourceIdentify> <unknown> { mediate: mediateQuerySourceIdentify };
    context = new ActionContext({ [KeysInitQuery.dataFactory.name]: DF });
  });

  it('should identify logical sources that read the same data once', async() => {
    const constructs = [ createConstruct('$.a[*]'), createConstruct('$.b[*]') ];
    const identified = await identifyMappingSources(constructs, mediatorQuerySourceIdentify, context);
    expect(mediateQuerySourceIdentify).toHaveBeenCalledTimes(1);
    expect(mediateQuerySourceIdentify).toHaveBeenCalledWith({
      querySourceUnidentified: {
        type: 'logicalSource',
        value: 'people.json',
        referenceFormulation: JSONPATH,
        context: undefined,
      },
      context,
    });
    // Each SOURCE operation is assigned to that query source, and keeps its own iterator
    expect(identified).toHaveLength(2);
    for (const [ index, iterator ] of [ '$.a[*]', '$.b[*]' ].entries()) {
      const serialized = JSON.stringify(identified[index]);
      expect(serialized).toContain('"scopedSource":{"source":{"referenceValue":"people.json"');
      expect(serialized).toContain(JSON.stringify(iterator));
    }
    expect(JSON.stringify(constructs)).not.toContain('scopedSource');
  });

  it('should identify each logical source with the context that is given for it', async() => {
    await identifyMappingSources(
      [ createConstruct('$.a[*]') ],
      mediatorQuerySourceIdentify,
      context,
      sourceUrl => context.set(KeysQueryParseMapping.mappingDirectory, sourceUrl),
    );
    expect(mediateQuerySourceIdentify).toHaveBeenCalledWith(expect.objectContaining({
      querySourceUnidentified: expect.objectContaining({
        context: context.set(KeysQueryParseMapping.mappingDirectory, 'people.json'),
      }),
    }));
  });
});
