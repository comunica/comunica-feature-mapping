import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join, parse } from 'node:path';
import { ActorQueryParse } from '@comunica/bus-query-parse';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import { Algebra } from '@comunica/utils-algebra';
import { KeysQueryParseMapping, MappingAlgebraFactory } from '@comunica/utils-mapping';
import arrayifyStream from 'arrayify-stream';
import { Parser } from 'n3';
import { DataFactory } from 'rdf-data-factory';
import { stringToTerm, termToString } from 'rdf-string';
import { Readable } from 'readable-stream';
import { ActorQueryParseRml } from '../lib/ActorQueryParseRml';
import { RmlAlgebra, RmlAlgebraFactory } from '../lib/rmlAlgebra';
import { createRmlAlgebraContext, rmlToAlgebraBuilder } from '../lib/toAlgebra';
import { lowerRmlAlgebra } from '../lib/toSparql';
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
 * List the RML algebra expressions of a directory of static lowering tests.
 * @param directory The directory, relative to the lowering directory of the statics directory.
 * @return The name of each expression, its path, and the path of its expected result without extension.
 */
function listStaticOperations(directory: string): [name: string, operationPath: string, expectedPath: string][] {
  const path = join(STATICS_DIRECTORY, 'lowering', directory);
  return readdirSync(path)
    .filter(file => file.endsWith('.rml.json'))
    .map((file) => {
      const name = file.slice(0, -'.rml.json'.length);
      return [ name, join(path, file), join(path, name) ];
    });
}

/**
 * Read an RML algebra expression of a static lowering test, written as {@link toStaticJson} writes it.
 * @param path The path of the expression.
 * @return The expression.
 */
function readStaticOperation(path: string): RmlAlgebra.Operation {
  const factory = new RmlAlgebraFactory();
  const toExpression = (value: any): RmlAlgebra.Expression => {
    if (typeof value === 'string') {
      return factory.createTermExpression(<RmlAlgebra.TermExpression['term']> stringToTerm(value, DF));
    }
    return 'attribute' in value ?
      factory.createAttributeExpression(value.attribute) :
      factory.createFunctionExpression(value.function, value.args.map(toExpression));
  };
  const toOperation = (value: any): RmlAlgebra.Operation => {
    switch (value.type) {
      case RmlAlgebra.Types.EXTEND:
        return { ...value, input: toOperation(value.input), expression: toExpression(value.expression) };
      case RmlAlgebra.Types.PROJECT:
        return { ...value, input: toOperation(value.input) };
      case RmlAlgebra.Types.EQJOIN:
      case RmlAlgebra.Types.UNION:
        return { ...value, input: value.input.map(toOperation) };
      default:
        return value;
    }
  };
  return toOperation(JSON.parse(readFileSync(path, 'utf8')));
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
 * Serialize a value into JSON, with its RDF terms and term expressions in the compact string form of rdf-string.
 * @param value The value, such as an algebra operation.
 * @return The JSON, indented and ending in a newline.
 */
function toStaticJson(value: unknown): string {
  const replacer = (_: string, entry: any): any => {
    if (typeof entry?.termType === 'string') {
      return termToString(entry);
    }
    // The extend expressions of the RML algebra are written without their type
    if (entry?.type === RmlAlgebra.Types.EXPRESSION && entry.subType !== RmlAlgebra.ExpressionTypes.TERM) {
      return entry.subType === RmlAlgebra.ExpressionTypes.ATTRIBUTE ?
          { attribute: entry.attribute } :
          { function: entry.function, args: entry.args };
    }
    return entry?.subType === Algebra.ExpressionTypes.TERM ? termToString(entry.term) : entry;
  };
  return `${JSON.stringify(value, replacer, 2)}\n`;
}

describe('ActorQueryParseRml', () => {
  let actor: ActorQueryParseRml;
  let mediatorRdfParse: any;
  let context: IActionContext;

  /**
   * Translate a Turtle mapping into its operation.
   * @param mapping The mapping.
   * @param baseIRI The base IRI of the mapping.
   * @return The operation of the mapping.
   */
  async function translate(mapping: string, baseIRI?: string): Promise<unknown> {
    return (await actor.run({ query: mapping, baseIRI, context })).operation;
  }

  beforeEach(() => {
    mediatorRdfParse = {
      mediate: jest.fn(async(action: any) => {
        const turtle = (await arrayifyStream(action.handle.data)).join('');
        const parser = new Parser({
          factory: DF,
          format: action.handleMediaType,
          baseIRI: action.handle.metadata.baseIRI,
          blankNodePrefix: '',
        });
        return { handle: { data: Readable.from(parser.parse(turtle)) }};
      }),
    };
    actor = new ActorQueryParseRml({ name: 'actor', bus: new Bus({ name: 'bus' }), mediatorRdfParse });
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
      expect(mediatorRdfParse.mediate).toHaveBeenCalledWith(expect.objectContaining({
        handle: expect.objectContaining({ metadata: { baseIRI: STATICS_BASE_IRI }}),
        handleMediaType: 'text/turtle',
      }));
    });

    it('should parse the mapping in the media type of the context', async() => {
      context = context.set(KeysQueryParseMapping.mappingMediaType, 'application/ld+json');
      await translate(mapping);
      expect(mediatorRdfParse.mediate).toHaveBeenCalledWith(expect.objectContaining({
        handleMediaType: 'application/ld+json',
      }));
    });

    /**
     * Translate the mapping, and get the URL of the source it reads.
     * @return The source URL of the mapping source in the operation.
     */
    async function translateSourceUrl(): Promise<string> {
      const [ , sourceUrl ] = /"sourceUrl":"([^"]*)"/u.exec(JSON.stringify(await translate(mapping)))!;
      return sourceUrl;
    }

    it('should keep source paths in the mapping directory without a mapping directory', async() => {
      await expect(translateSourceUrl()).resolves.toBe('people.csv');
    });

    it('should resolve source paths against a mapping directory with a trailing slash', async() => {
      context = context.set(KeysQueryParseMapping.mappingDirectory, 'file:///mappings/');
      await expect(translateSourceUrl()).resolves.toBe('file:///mappings/people.csv');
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

    /**
     * Translate the mapping of a static test into the RML algebra, as the actor does before lowering it.
     * @param mappingPath The path of the mapping.
     * @return The RML algebra expression of the mapping.
     */
    function translateStaticMappingToRmlAlgebra(mappingPath: string): RmlAlgebra.Operation {
      const mappingQuads = new Parser({
        factory: DF,
        format: STATICS_MAPPING_MEDIA_TYPES[extname(mappingPath)],
        baseIRI: STATICS_BASE_IRI,
        blankNodePrefix: '',
      }).parse(readFileSync(mappingPath, 'utf8'));
      return rmlToAlgebraBuilder.build().readAndTranslateMapping(createRmlAlgebraContext({
        mappingQuads,
        dataFactory: DF,
        algebraFactory: new RmlAlgebraFactory(),
        baseIRI: STATICS_BASE_IRI,
        mappingDirectory: STATICS_MAPPING_DIRECTORY,
      }));
    }

    it.each(listStaticMappings('valid'))('should translate %s into the RML algebra', (_, mappingPath, expectedPath) => {
      const actual = toStaticJson(translateStaticMappingToRmlAlgebra(mappingPath));
      expect(JSON.parse(actual)).toEqual(JSON.parse(readExpectedResult(`${expectedPath}.rml.json`, actual)));
    });

    it.each(listStaticMappings('valid'))('should lower %s into SPARQL', async(_, mappingPath, expectedPath) => {
      const actual = toStaticJson(await translateStaticMapping(mappingPath));
      expect(JSON.parse(actual)).toEqual(JSON.parse(readExpectedResult(`${expectedPath}.sparql.json`, actual)));
    });

    it.each(listStaticMappings('invalid'))('should reject %s', async(_, mappingPath, expectedPath) => {
      const error: unknown = await translateStaticMapping(mappingPath).catch((rejection: Error) => rejection);
      expect(error).toBeInstanceOf(Error);
      const { message } = <Error> error;
      expect(message).toBe(readExpectedResult(`${expectedPath}.txt`, `${message}\n`).trimEnd());
    });
  });

  describe('lowering the static RML algebra', () => {
    const lowerContext = { dataFactory: DF, algebraFactory: new MappingAlgebraFactory(DF) };

    it.each(listStaticOperations('valid'))('should lower %s', (_, operationPath, expectedPath) => {
      const actual = toStaticJson(lowerRmlAlgebra(readStaticOperation(operationPath), lowerContext));
      expect(JSON.parse(actual)).toEqual(JSON.parse(readExpectedResult(`${expectedPath}.sparql.json`, actual)));
    });

    it.each(listStaticOperations('invalid'))('should not lower %s', (_, operationPath, expectedPath) => {
      const operation = readStaticOperation(operationPath);
      let error: unknown;
      try {
        lowerRmlAlgebra(operation, lowerContext);
      } catch (thrown: unknown) {
        error = thrown;
      }
      expect(error).toBeInstanceOf(Error);
      const { message } = <Error> error;
      expect(message).toBe(readExpectedResult(`${expectedPath}.txt`, `${message}\n`).trimEnd());
    });
  });
});
