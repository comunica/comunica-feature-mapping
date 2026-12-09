import type { IActionQueryParse } from '@comunica/bus-query-parse';
import { ActorQueryParse } from '@comunica/bus-query-parse';

import type {
  IActionRdfParseHandle,
  IActorOutputRdfParseHandle,
  MediatorRdfParseHandle,
} from '@comunica/bus-rdf-parse';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import { Algebra, AlgebraFactory } from '@comunica/utils-algebra';
import { KeysQueryParseMapping } from '@comunica/utils-mapping';
import arrayifyStream from 'arrayify-stream';
import { Parser } from 'n3';
import { DataFactory } from 'rdf-data-factory';
import { Readable } from 'readable-stream';
import { ActorQueryParseRml } from '../lib/ActorQueryParseRml';
import '@comunica/utils-jest';

const DF = new DataFactory();

describe('ActorQueryParseRml', () => {
  let actor: ActorQueryParseRml;
  let mediateRdfParse: jest.Mock<Promise<IActorOutputRdfParseHandle>, [IActionRdfParseHandle]>;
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
    const mediatorRdfParse: Pick<MediatorRdfParseHandle, 'mediate'> = { mediate: mediateRdfParse };

    actor = new ActorQueryParseRml({
      name: 'actor',
      bus: new Bus({ name: 'bus' }),
      mediatorRdfParse: <MediatorRdfParseHandle> mediatorRdfParse,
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

    it('should parse the mapping with the base IRI of the action, not that of the generated terms', async() => {
      const relativeMapping = mapping
        .replace('rml:subject <http://example.org/person>', 'rml:subjectMap [ rml:reference "id" ]');
      const action = { ...createAction(relativeMapping, 'http://base.org/'), baseIRI: 'http://example.org/mapping.ttl' };
      const { operation } = await actor.run(action);
      expect(mediateRdfParse).toHaveBeenCalledWith(expect.objectContaining({
        handle: expect.objectContaining({ metadata: { baseIRI: 'http://example.org/mapping.ttl' }}),
      }));
      expect(JSON.stringify(operation)).toContain('"value":"http://base.org/"');
    });

    it('should parse the mapping in the media type of the context', async() => {
      context = context.set(KeysQueryParseMapping.mappingMediaType, 'application/ld+json');
      await actor.run(createAction(mapping));
      expect(mediateRdfParse).toHaveBeenCalledWith(expect.objectContaining({
        handleMediaType: 'application/ld+json',
      }));
    });

    it('should give the distinct quads of the constructs, with SOURCE operations without query source', async() => {
      const { operation } = await actor.run(createAction(mapping));
      expect(operation.type).toBe(Algebra.Types.DISTINCT);
      const serialized = JSON.stringify(operation);
      expect(serialized).toContain('"sourceUrl":"people.csv"');
      expect(serialized).not.toContain('scopedSource');
    });

    it('should reject a mapping that is not valid', async() => {
      await expect(actor.run(createAction('<http://example.org/a> <http://w3id.org/rml/subject> "literal" .')))
        .rejects.toThrow('The constant Literal "literal" is not allowed as RML subject');
    });
  });

  describe('createDistinctQuads', () => {
    const algebraFactory = new AlgebraFactory(DF);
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
