import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join, parse } from 'node:path';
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
import { KeysDereference, KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext, IQuerySource } from '@comunica/types';
import { Algebra } from '@comunica/utils-algebra';
import type { IQuerySourceUnidentifiedLogicalSource, MappingSource } from '@comunica/utils-mapping';
import { KeysQueryParseMapping } from '@comunica/utils-mapping';
import { getOperationSource } from '@comunica/utils-query-operation';
import type * as RDF from '@rdfjs/types';
import arrayifyStream from 'arrayify-stream';
import { Parser } from 'n3';
import { DataFactory } from 'rdf-data-factory';
import { termToString } from 'rdf-string';
import { Readable } from 'readable-stream';
import { ActorQueryParseRml } from '../lib/ActorQueryParseRml';
import '@comunica/utils-jest';

const DF = new DataFactory();

/**
 * The directory of the static tests: mappings with the algebra or error that they translate into.
 */
const STATICS_DIRECTORY = join(__dirname, 'statics');
const STATICS_BASE_IRI = 'http://base.org/';
const STATICS_MAPPING_DIRECTORY = 'file:///mappings';
/**
 * The media type per extension of the mappings of the static tests: Turtle, or TriG for mappings with named graphs.
 */
const STATICS_MAPPING_MEDIA_TYPES: Record<string, string> = { '.ttl': 'text/turtle', '.trig': 'application/trig' };

/**
 * List the mappings of a directory of static tests.
 * @param directory The directory, relative to the statics directory.
 * @return The name of each mapping, its path, and the path of its expected result without extension.
 */
function listStaticMappings(directory: string): [name: string, mappingPath: string, expectedPath: string][] {
  return readdirSync(join(STATICS_DIRECTORY, directory))
    .filter(file => extname(file) in STATICS_MAPPING_MEDIA_TYPES)
    .map((file) => {
      const { name } = parse(file);
      return [ name, join(STATICS_DIRECTORY, directory, file), join(STATICS_DIRECTORY, directory, name) ];
    });
}

/**
 * Read the expected result of a static test, first overwriting it with the actual result if UPDATE_STATICS is set.
 * @param path The path of the expected result.
 * @param actual The actual result.
 * @return The expected result.
 */
function readExpectedResult(path: string, actual: string): string {
  if (process.env.UPDATE_STATICS) {
    writeFileSync(path, actual);
  }
  return readFileSync(path, 'utf8');
}

/**
 * Check if a value is an RDF term.
 * @param value A value.
 * @return If it has a term type.
 */
function isTerm(value: unknown): value is RDF.Term {
  return typeof value === 'object' && value !== null && 'termType' in value && typeof value.termType === 'string';
}

/**
 * Check if a value is a term expression.
 * @param value A value.
 * @return If it is an expression of the term subtype.
 */
function isTermExpression(value: unknown): value is Algebra.TermExpression {
  return typeof value === 'object' && value !== null && 'subType' in value &&
    value.subType === Algebra.ExpressionTypes.TERM;
}

/**
 * Serialize a value into JSON, with its RDF terms and term expressions in the compact string form of rdf-string.
 * @param value The value, such as an algebra operation.
 * @return The JSON, indented and ending in a newline.
 */
function toStaticJson(value: unknown): string {
  const replacer = (_: string, entry: unknown): unknown => {
    if (isTerm(entry)) {
      return termToString(entry);
    }
    return isTermExpression(entry) ? termToString(entry.term) : entry;
  };
  return `${JSON.stringify(value, replacer, 2)}\n`;
}

describe('ActorQueryParseRml', () => {
  let actor: ActorQueryParseRml;
  let mediateRdfParse: jest.Mock<Promise<IActorOutputRdfParseHandle>, [IActionRdfParseHandle]>;
  let mediateQuerySourceIdentify: jest.Mock<Promise<IActorQuerySourceIdentifyOutput>, [IActionQuerySourceIdentify]>;
  let context: IActionContext;

  /**
   * Translate a Turtle mapping into its operation.
   * @param mapping The mapping.
   * @param baseIRI The base IRI of the mapping.
   * @return The operation of the mapping.
   */
  async function translate(mapping: string, baseIRI?: string): Promise<unknown> {
    const mappingContext = baseIRI === undefined ? context : context.set(KeysInitQuery.baseIRI, baseIRI);
    return (await actor.run({ query: mapping, context: mappingContext })).operation;
  }

  beforeEach(() => {
    mediateRdfParse = jest.fn<Promise<IActorOutputRdfParseHandle>, [IActionRdfParseHandle]>(async(action) => {
      const turtle = (await arrayifyStream(action.handle.data)).join('');
      const parser = new Parser({
        factory: DF,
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
        const description = { referenceValue: value, referenceFormulation };
        const source: Pick<IQuerySource, 'referenceValue'> = description;
        return { querySource: { source: <IQuerySource> source }};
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

    it('should parse the mapping as Turtle with the base IRI', async() => {
      await translate(mapping, STATICS_BASE_IRI);
      expect(mediateRdfParse).toHaveBeenCalledWith(expect.objectContaining({
        handle: expect.objectContaining({ metadata: { baseIRI: STATICS_BASE_IRI }}),
        handleMediaType: 'text/turtle',
      }));
    });

    it('should parse the mapping in the media type of the context', async() => {
      context = context.set(KeysQueryParseMapping.mappingMediaType, 'application/ld+json');
      await translate(mapping);
      expect(mediateRdfParse).toHaveBeenCalledWith(expect.objectContaining({
        handleMediaType: 'application/ld+json',
      }));
    });

    /**
     * Translate the mapping, and get the URL of the logical source it reads.
     * @return The URL of the logical source that the mapping source below the distinct construct is assigned to.
     */
    async function translateSourceUrl(): Promise<unknown> {
      const { input: { input }} = <{ input: { input: MappingSource }}> await translate(mapping);
      return getOperationSource(input)!.source.referenceValue;
    }

    it('should keep source paths in the mapping directory without a mapping directory', async() => {
      await expect(translateSourceUrl()).resolves.toBe('people.csv');
    });

    it('should resolve source paths against a mapping directory with a trailing slash', async() => {
      context = context.set(KeysQueryParseMapping.mappingDirectory, 'file:///mappings/');
      await expect(translateSourceUrl()).resolves.toBe('file:///mappings/people.csv');
    });

    it('should identify logical sources that read the same data once', async() => {
      await translate(`
@prefix rml: <http://w3id.org/rml/> .
<http://example.org/PersonMap>
  rml:logicalSource [ rml:source "people.json" ; rml:referenceFormulation rml:JSONPath ; rml:iterator "$.a[*]" ] ;
  rml:subject <http://example.org/person> ;
  rml:predicateObjectMap [ rml:predicate <http://example.org/a> ; rml:object <http://example.org/b> ] .
<http://example.org/OtherPersonMap>
  rml:logicalSource [ rml:source "people.json" ; rml:referenceFormulation rml:JSONPath ; rml:iterator "$.b[*]" ] ;
  rml:subject <http://example.org/person> ;
  rml:predicateObjectMap [ rml:predicate <http://example.org/a> ; rml:object <http://example.org/c> ] .`);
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

    it('should scope generated blank nodes, by the empty scope without a scope in the context', async() => {
      // The mapping has no blank nodes itself, as their labels would change those of the static tests
      const blankNodeMapping = `
@prefix rml: <http://w3id.org/rml/> .
@prefix ex: <http://example.org/> .
ex:PersonMap rml:logicalSource ex:Source ; rml:subjectMap ex:SubjectMap ; rml:predicateObjectMap ex:ObjectMap .
ex:Source rml:source "people.csv" .
ex:SubjectMap rml:template "person {id}" ; rml:termType rml:BlankNode .
ex:ObjectMap rml:predicate ex:a ; rml:object ex:b .`;
      // The string that identifies a blank node starts with its scope and the length of that scope
      const translateBlankNodeParts = async(): Promise<string> =>
        toStaticJson(await translate(blankNodeMapping)).replaceAll(/\s+/gu, ' ');
      await expect(translateBlankNodeParts()).resolves.toContain('"\\"0:\\"", "\\"person \\"", "?reference0"');
      context = context.set(KeysQueryParseMapping.blankNodeScope, 'scope');
      await expect(translateBlankNodeParts()).resolves.toContain('"\\"5:scope\\"", "\\"person \\"", "?reference0"');
    });

    it('should keep logical sources from reading local files if the mapping may not', async() => {
      context = context.set(KeysDereference.blockFileAccess, true);
      await translate(mapping);
      expect(mediateQuerySourceIdentify).toHaveBeenCalledWith(expect.objectContaining({
        querySourceUnidentified: expect.objectContaining({
          context: new ActionContext({ [KeysDereference.blockFileAccess.name]: true }),
        }),
      }));
    });
  });

  describe('run on the static tests', () => {
    /**
     * Translate the mapping of a static test, in the media type of its extension.
     * @param mappingPath The path of the mapping.
     * @return The operation of the mapping.
     */
    async function translateStaticMapping(mappingPath: string): Promise<unknown> {
      context = context.set(KeysQueryParseMapping.mappingMediaType, STATICS_MAPPING_MEDIA_TYPES[extname(mappingPath)]);
      return translate(readFileSync(mappingPath, 'utf8'), STATICS_BASE_IRI);
    }

    beforeEach(() => {
      context = context.set(KeysQueryParseMapping.mappingDirectory, STATICS_MAPPING_DIRECTORY);
    });

    it.each(listStaticMappings('valid'))('should translate %s', async(_, mappingPath, expectedPath) => {
      const actual = toStaticJson(await translateStaticMapping(mappingPath));
      expect(JSON.parse(actual)).toEqual(JSON.parse(readExpectedResult(`${expectedPath}.json`, actual)));
    });

    it.each(listStaticMappings('invalid'))('should reject %s', async(_, mappingPath, expectedPath) => {
      const error: unknown = await translateStaticMapping(mappingPath).catch((rejection: Error) => rejection);
      expect(error).toBeInstanceOf(Error);
      const { message } = <Error> error;
      expect(message).toBe(readExpectedResult(`${expectedPath}.txt`, `${message}\n`).trimEnd());
    });
  });
});
