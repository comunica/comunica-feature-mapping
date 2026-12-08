import type { IActionQueryParse } from '@comunica/bus-query-parse';
import { ActorQueryParse } from '@comunica/bus-query-parse';
import type {
  IActionQuerySourceIdentify,
  IActorQuerySourceIdentifyOutput,
  MediatorQuerySourceIdentify,
} from '@comunica/bus-query-source-identify';
import type {
  IActionRdfParseHandle,
  IActorOutputRdfParseHandle,
  MediatorRdfParseHandle,
} from '@comunica/bus-rdf-parse';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext, IQuerySource, IQuerySourceWrapper } from '@comunica/types';
import { Algebra } from '@comunica/utils-algebra';
import type { IQuerySourceUnidentifiedLogicalSource } from '@comunica/utils-mapping';
import { KeysQueryParseMapping, MappingAlgebraFactory } from '@comunica/utils-mapping';
import arrayifyStream from 'arrayify-stream';
import { Parser } from 'n3';
import { DataFactory } from 'rdf-data-factory';
import { Readable } from 'readable-stream';
import { ActorQueryParseRml } from '../lib/ActorQueryParseRml';
import '@comunica/utils-jest';

const DF = new DataFactory();

/**
 * Describe an identified logical source by what it was identified from.
 * @param value The URL or path of its data.
 * @param referenceFormulation The IRI of its reference formulation.
 * @return The query source.
 */
function describeQuerySource(value: string, referenceFormulation: string): IQuerySourceWrapper {
  return { source: <IQuerySource> <unknown> { referenceValue: value, referenceFormulation }};
}

describe('ActorQueryParseRml', () => {
  let actor: ActorQueryParseRml;
  let mediateRdfParse: jest.Mock<Promise<IActorOutputRdfParseHandle>, [IActionRdfParseHandle]>;
  let mediateQuerySourceIdentify: jest.Mock<Promise<IActorQuerySourceIdentifyOutput>, [IActionQuerySourceIdentify]>;
  let context: IActionContext;

  /**
   * Create the action to translate a Turtle mapping.
   * @param mapping The mapping.
   * @param baseIRI The base IRI of the mapping.
   * @return The action.
   */
  function createAction(mapping: string, baseIRI?: string): IActionQueryParse {
    return { query: mapping, context: baseIRI === undefined ? context : context.set(KeysInitQuery.baseIRI, baseIRI) };
  }

  beforeEach(() => {
    mediateRdfParse = jest.fn<Promise<IActorOutputRdfParseHandle>, [IActionRdfParseHandle]>(async(action) => {
      const turtle = (await arrayifyStream(action.handle.data)).join('');
      // A fresh factory with a fixed prefix labels the blank nodes of each parse the same way
      const parser = new Parser({
        factory: new DataFactory({ blankNodePrefix: 'df_' }),
        format: action.handleMediaType,
        baseIRI: action.handle.metadata?.baseIRI,
        blankNodePrefix: '',
      });
      return { handle: { data: Readable.from(parser.parse(turtle)) }};
    });
    // An identified logical source is only described by what it was identified from
    mediateQuerySourceIdentify = jest.fn<Promise<IActorQuerySourceIdentifyOutput>, [IActionQuerySourceIdentify]>(
      async(action) => {
        const { value, referenceFormulation } = <IQuerySourceUnidentifiedLogicalSource> action.querySourceUnidentified;
        return { querySource: describeQuerySource(value, referenceFormulation) };
      },
    );
    const mediatorRdfParse: Pick<MediatorRdfParseHandle, 'mediate'> = { mediate: mediateRdfParse };
    const mediatorQuerySourceIdentify: Pick<MediatorQuerySourceIdentify, 'mediate'> =
      { mediate: mediateQuerySourceIdentify };

    actor = new ActorQueryParseRml({
      name: 'actor',
      bus: new Bus({ name: 'bus' }),
      mediatorRdfParse: <MediatorRdfParseHandle> mediatorRdfParse,
      mediatorQuerySourceIdentify: <MediatorQuerySourceIdentify> mediatorQuerySourceIdentify,
    });
    context = new ActionContext({ [KeysInitQuery.dataFactory.name]: DF });
  });

  it('should be an ActorQueryParse', () => {
    expect(actor).toBeInstanceOf(ActorQueryParse);
  });

  describe('test', () => {
    it('should pass on the rml format', async() => {
      await expect(actor.test({ query: '', queryFormat: { language: 'rml', version: '1.0' }, context }))
        .resolves.toPassTestVoid();
    });

    it('should fail on other formats', async() => {
      await expect(actor.test({ query: '', queryFormat: { language: 'sparql', version: '1.1' }, context }))
        .resolves.toFailTest('This actor can only parse RML mappings');
      await expect(actor.test({ query: '', context })).resolves.toFailTest('This actor can only parse RML mappings');
    });
  });

  describe('run', () => {
    const mapping = `
@prefix rml: <http://w3id.org/rml/> .
<http://example.org/PersonMap>
  rml:logicalSource [ rml:source [ rml:root rml:MappingDirectory ; rml:path "people.csv" ] ] ;
  rml:subject <http://example.org/person> ;
  rml:predicateObjectMap [ rml:predicate <http://example.org/a> ; rml:object <http://example.org/b> ] .`;

    it('should parse the mapping as Turtle with the base IRI of the context', async() => {
      await actor.run(createAction(mapping, 'http://base.org/'));
      expect(mediateRdfParse).toHaveBeenCalledWith(expect.objectContaining({
        handle: expect.objectContaining({ metadata: { baseIRI: 'http://base.org/' }}),
        handleMediaType: 'text/turtle',
      }));
    });

    it('should parse the mapping in the media type of the context', async() => {
      context = context.set(KeysQueryParseMapping.mappingMediaType, 'application/ld+json');
      await actor.run(createAction(mapping));
      expect(mediateRdfParse).toHaveBeenCalledWith(expect.objectContaining({
        handleMediaType: 'application/ld+json',
      }));
    });

    it('should identify logical sources that read the same data once', async() => {
      await actor.run(createAction(`
@prefix rml: <http://w3id.org/rml/> .
<http://example.org/PersonMap>
  rml:logicalSource [ rml:source "people.json" ; rml:referenceFormulation rml:JSONPath ; rml:iterator "$.a[*]" ] ;
  rml:subject <http://example.org/person> ;
  rml:predicateObjectMap [ rml:predicate <http://example.org/a> ; rml:object <http://example.org/b> ] .
<http://example.org/OtherPersonMap>
  rml:logicalSource [ rml:source "people.json" ; rml:referenceFormulation rml:JSONPath ; rml:iterator "$.b[*]" ] ;
  rml:subject <http://example.org/person> ;
  rml:predicateObjectMap [ rml:predicate <http://example.org/a> ; rml:object <http://example.org/c> ] .`));
      expect(mediateQuerySourceIdentify).toHaveBeenCalledTimes(1);
      expect(mediateQuerySourceIdentify).toHaveBeenCalledWith({
        querySourceUnidentified: {
          type: 'logicalSource',
          value: 'people.json',
          referenceFormulation: 'http://w3id.org/rml/JSONPath',
          context: undefined,
        },
        context,
      });
    });

    it('should give the distinct quads of the constructs of the mapping, with identified logical sources', async() => {
      const { operation } = await actor.run(createAction(mapping));
      expect(operation.type).toBe(Algebra.Types.DISTINCT);
      expect(JSON.stringify(operation)).toContain('"scopedSource":{"source":{"referenceValue":"people.csv"');
    });

    it('should reject a mapping that is not valid', async() => {
      await expect(actor.run(createAction('<http://example.org/a> <http://w3id.org/rml/subject> "literal" .')))
        .rejects.toThrow('The constant Literal "literal" is not allowed as RML subject');
    });
  });

  describe('createDistinctQuads', () => {
    const algebraFactory = new MappingAlgebraFactory(DF);
    const construct = algebraFactory.createConstruct(algebraFactory.createValues([], [{}]), []);

    it('should give each quad of the constructs once', () => {
      expect(ActorQueryParseRml.createDistinctQuads([ construct, construct ], algebraFactory))
        .toEqual(algebraFactory.createDistinct(algebraFactory.createUnion([ construct, construct ])));
      expect(ActorQueryParseRml.createDistinctQuads([ construct ], algebraFactory))
        .toEqual(algebraFactory.createDistinct(construct));
    });

    it('should give no quads without constructs', () => {
      expect(ActorQueryParseRml.createDistinctQuads([], algebraFactory)).toEqual(algebraFactory
        .createDistinct(algebraFactory.createConstruct(algebraFactory.createValues([], []), [])));
    });
  });
});
