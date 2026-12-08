import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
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
import { RML_REFERENCE_FORMULATION_CSV } from '@comunica/bus-resolve-mapping-source';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext, IQuerySource, IQuerySourceWrapper } from '@comunica/types';
import { Algebra } from '@comunica/utils-algebra';
import type { IQuerySourceUnidentifiedLogicalSource } from '@comunica/utils-mapping';
import {
  KeysQueryParseMapping,
  MappingAlgebraFactory,
  WELL_FORMED_LANGUAGE_TAG as MAPPING_LANGUAGE_TAG,
} from '@comunica/utils-mapping';
import arrayifyStream from 'arrayify-stream';
import { Parser } from 'n3';
import { DataFactory } from 'rdf-data-factory';
import { stringToTerm, termToString } from 'rdf-string';
import { Readable } from 'readable-stream';
import { ActorQueryParseRml } from '../lib/ActorQueryParseRml';
import { identifyMappingSources } from '../lib/identifyMappingSources';
import { getRmlSchema, RmlAlgebra, RmlAlgebraFactory } from '../lib/rmlAlgebra';
import { RmlVocabulary, WELL_FORMED_LANGUAGE_TAG } from '../lib/RmlVocabulary';
import { createRmlAlgebraContext, rmlToAlgebraBuilder } from '../lib/toRmlAlgebra';
import type { IRmlOptimizeContext } from '../lib/transformToSparql';
import { lowerRmlDataset, lowerRmlOperation, optimizeExpressions } from '../lib/transformToSparql';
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

/**
 * The context to lower the static RML algebra with.
 */
const lowerContext: IRmlOptimizeContext = {
  dataFactory: DF,
  algebraFactory: new MappingAlgebraFactory(DF),
  blankNodeScope: '',
};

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
 * List the files of a directory of static tests.
 * @param directory The directory, relative to the statics directory.
 * @param extensions The extensions of the files to list.
 * @return The name, path, and path of the expected result without extension of each file.
 */
function listStatics(directory: string, extensions: string[]): [name: string, path: string, expectedPath: string][] {
  return readdirSync(join(STATICS_DIRECTORY, directory)).flatMap((file) => {
    const extension = extensions.find(candidate => file.endsWith(candidate));
    if (!extension) {
      return [];
    }
    const name = file.slice(0, -extension.length);
    const path = join(STATICS_DIRECTORY, directory);
    return [[ name, join(path, file), join(path, name) ]];
  });
}

/**
 * Read the RML algebra of a static lowering test, written as {@link toStaticJson} writes it.
 * @param path The path of the RML algebra.
 * @return The RML algebra.
 */
function readStaticOperation(path: string): RmlAlgebra.Operation {
  const factory = new RmlAlgebraFactory();
  const toExpression = (value: any): RmlAlgebra.Expression => typeof value === 'string' ?
    factory.createTermExpression(<RmlAlgebra.Term> stringToTerm(value, DF)) :
    value;
  return JSON.parse(readFileSync(path, 'utf8'), (key, value) => {
    if (value?.function) {
      return factory.createFunctionExpression(value.function, value.args.map(toExpression));
    }
    if (value?.attribute && !value.type) {
      return factory.createAttributeExpression(value.attribute);
    }
    if (key === 'tuples') {
      return value.map((tuple: Record<string, string>) => Object.fromEntries(Object.entries(tuple)
        .map(([ attribute, term ]) => [ attribute, stringToTerm(term, DF) ])));
    }
    return key === 'expression' ? toExpression(value) : value;
  });
}

/**
 * Check that a value is the JSON of the expected result of a static test.
 * @param value The value, such as an algebra operation.
 * @param expectedPath The path of the expected result.
 */
function expectStaticJson(value: unknown, expectedPath: string): void {
  const actual = toStaticJson(value);
  expect(JSON.parse(actual)).toEqual(JSON.parse(readExpectedResult(expectedPath, actual)));
}

/**
 * Check that a static test failed with the error of its expected result.
 * @param error The error, if any.
 * @param expectedPath The path of the expected result without extension.
 */
function expectStaticError(error: unknown, expectedPath: string): void {
  expect(error).toBeInstanceOf(Error);
  const { message } = <Error> error;
  expect(message).toBe(readExpectedResult(`${expectedPath}.txt`, `${message}\n`).trimEnd());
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

  /**
   * Parse the mapping of an action, and translate it into the RML algebra.
   * @param action The action with the mapping.
   * @return The RML algebra of the mapping.
   */
  async function translateToRmlAlgebra(action: IActionQueryParse): Promise<RmlAlgebra.Operation> {
    return rmlToAlgebraBuilder.build().readAndTranslateMapping(createRmlAlgebraContext({
      mappingQuads: await actor.parseMapping(action),
      dataFactory: DF,
      baseIRI: action.context.get(KeysInitQuery.baseIRI),
      mappingDirectory: action.context.get(KeysQueryParseMapping.mappingDirectory),
    }));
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
      await actor.run(createAction(mapping, STATICS_BASE_IRI));
      expect(mediateRdfParse).toHaveBeenCalledWith(expect.objectContaining({
        handle: expect.objectContaining({ metadata: { baseIRI: STATICS_BASE_IRI }}),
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

    /**
     * Translate the mapping into the RML algebra, and get the URL of the source it reads.
     * @return The source URL of the source operator.
     */
    async function translateSourceUrl(): Promise<string> {
      let operation: RmlAlgebra.Operation = await translateToRmlAlgebra(createAction(mapping));
      while ('input' in operation) {
        operation = Array.isArray(operation.input) ? operation.input[0] : operation.input;
      }
      return (<RmlAlgebra.Source> operation).logicalSource.sourceUrl;
    }

    it('should keep source paths in the mapping directory without a mapping directory', async() => {
      await expect(translateSourceUrl()).resolves.toBe('people.csv');
    });

    it('should resolve source paths against a mapping directory with a trailing slash', async() => {
      context = context.set(KeysQueryParseMapping.mappingDirectory, 'file:///mappings/');
      await expect(translateSourceUrl()).resolves.toBe('file:///mappings/people.csv');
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

    it('should scope generated blank nodes, by the empty scope without a scope in the context', async() => {
      // The mapping has no blank nodes itself, as their labels would change those of the static tests
      const blankNodeMapping = `
@prefix rml: <http://w3id.org/rml/> .
@prefix ex: <http://example.org/> .
ex:PersonMap rml:logicalSource ex:Source ; rml:subjectMap ex:SubjectMap ; rml:predicateObjectMap ex:ObjectMap .
ex:Source rml:source "people.csv" .
ex:SubjectMap rml:template "person {id}" ; rml:termType rml:BlankNode .
ex:ObjectMap rml:predicate ex:a ; rml:object ex:b .`;
      // The first argument of the blank node function is the scope
      const translateBlankNodeParts = async(): Promise<string> =>
        toStaticJson((await actor.run(createAction(blankNodeMapping))).operation).replaceAll(/\s+/gu, ' ');
      await expect(translateBlankNodeParts()).resolves.toContain('"name": "internal://blank", "args": [ "\\"\\"", {');
      context = context.set(KeysQueryParseMapping.blankNodeScope, 'scope');
      await expect(translateBlankNodeParts()).resolves
        .toContain('"name": "internal://blank", "args": [ "\\"scope\\"", {');
    });

    it('should translate a mapping into constructs per normalized triples map, with SOURCE operations', async() => {
      const constructs = actor.mappingTranslator.translateConstructs(
        await actor.parseMapping(createAction(mapping)),
        context,
      );
      // A construct for the default graph, and one for the other graphs
      const algebraFactory = new MappingAlgebraFactory(DF);
      const [ subject, predicate, object, graph ] = RmlAlgebra.QUAD_ATTRIBUTE_LIST.map(DF.variable);
      expect(constructs.map(construct => construct.template)).toEqual([
        [ algebraFactory.createPattern(subject, predicate, object) ],
        [ algebraFactory.createPattern(subject, predicate, object, graph) ],
      ]);
      // The SOURCE operations name their logical source, and are not assigned yet
      const serialized = JSON.stringify(constructs);
      expect(serialized).toContain('"sourceUrl":"people.csv"');
      expect(serialized).not.toContain('scopedSource');
      expect(mediateQuerySourceIdentify).not.toHaveBeenCalled();
    });

    it('should identify the logical sources of constructs, with the context of each', async() => {
      const constructs = actor.mappingTranslator.translateConstructs(
        await actor.parseMapping(createAction(mapping)),
        context,
      );
      const identified = await identifyMappingSources(
        constructs,
        actor.mediatorQuerySourceIdentify,
        context,
        sourceUrl => context.set(KeysQueryParseMapping.mappingDirectory, sourceUrl),
      );
      expect(mediateQuerySourceIdentify).toHaveBeenCalledWith(expect.objectContaining({
        querySourceUnidentified: expect.objectContaining({
          context: context.set(KeysQueryParseMapping.mappingDirectory, 'people.csv'),
        }),
      }));
      expect(JSON.stringify(identified)).toContain('"scopedSource":{"source":{"referenceValue":"people.csv"');
      expect(identified.map(construct => construct.template)).toEqual(constructs.map(construct => construct.template));
    });
  });

  describe('run on the static tests', () => {
    const mappingExtensions = Object.keys(STATICS_MAPPING_MEDIA_TYPES);

    /**
     * Create the action to translate the mapping of a static test, in the media type of its extension.
     * @param mappingPath The path of the mapping.
     * @return The action.
     */
    function createStaticAction(mappingPath: string): IActionQueryParse {
      context = context.set(KeysQueryParseMapping.mappingMediaType, STATICS_MAPPING_MEDIA_TYPES[extname(mappingPath)]);
      return createAction(readFileSync(mappingPath, 'utf8'), STATICS_BASE_IRI);
    }

    beforeEach(() => {
      context = context.set(KeysQueryParseMapping.mappingDirectory, STATICS_MAPPING_DIRECTORY);
    });

    it.each(listStatics('valid', mappingExtensions))('should translate, lower and optimize %s', async(
      _,
      path,
      expectedPath,
    ) => {
      const action = createStaticAction(path);
      const rmlAlgebra = await translateToRmlAlgebra(action);
      expectStaticJson(rmlAlgebra, `${expectedPath}.rml.json`);
      expectStaticJson(lowerRmlDataset(rmlAlgebra, lowerContext), `${expectedPath}.lowered.json`);
      const mappingQuads = await actor.parseMapping(action);
      const constructs = actor.mappingTranslator.translateConstructs(mappingQuads, action.context);
      expectStaticJson(constructs, `${expectedPath}.sparql.json`);
    });

    it.each(listStatics('invalid', mappingExtensions))('should reject %s', async(_, path, expectedPath) => {
      expectStaticError(await actor.run(createStaticAction(path)).catch((error: unknown) => error), expectedPath);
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

  describe('lowering the static RML algebra', () => {
    it.each(listStatics('lowering', [ '.rml.json' ]))('should lower and optimize %s', (_, path, expectedPath) => {
      const lowered = lowerRmlDataset(readStaticOperation(path), lowerContext);
      expectStaticJson(lowered, `${expectedPath}.lowered.json`);
      expectStaticJson(lowered.map(construct => optimizeExpressions(construct, lowerContext)), `${expectedPath}.sparql.json`);
    });

    it('should lower a union into the constructs of its relations', () => {
      const relation = readStaticOperation(join(STATICS_DIRECTORY, 'lowering', 'functions-in-any-position.rml.json'));
      const factory = new RmlAlgebraFactory();
      const constructs = lowerRmlDataset(relation, lowerContext);
      expect(lowerRmlDataset(factory.createUnion([ relation, relation ]), lowerContext))
        .toEqual([ ...constructs, ...constructs ]);
    });

    it('should lower a constant relation without tuples into no constructs', () => {
      const factory = new RmlAlgebraFactory();
      expect(lowerRmlDataset(factory.createRelation([ ...RmlAlgebra.QUAD_ATTRIBUTE_LIST ], []), lowerContext))
        .toEqual([]);
    });

    it('should lower a constant relation into its values', () => {
      const factory = new RmlAlgebraFactory();
      const tuples = [{ a: DF.literal('1') }, { a: DF.namedNode('http://example.org/a') }];
      expect(lowerRmlOperation(factory.createRelation([ 'a' ], tuples), lowerContext))
        .toEqual(lowerContext.algebraFactory.createValues([ DF.variable('a') ], tuples));
      expect(lowerRmlOperation(factory.createRelation([], [{}]), lowerContext))
        .toEqual(lowerContext.algebraFactory.createValues([], [{}]));
    });

    describe('with operators that are not defined on their operands', () => {
      const factory = new RmlAlgebraFactory();
      const logicalSource = { sourceUrl: 'people.csv', referenceFormulation: 'http://w3id.org/rml/CSV' };
      const source = factory.createSource(logicalSource, { a: 'name' });
      const otherSource = factory.createSource(logicalSource, { b: 'name' });
      const value = factory.createTermExpression(DF.literal('value'));

      it.each<[string, RmlAlgebra.Operation, string]>([
        [
          'an extend of an attribute of its input',
          factory.createExtend(source, 'a', value),
          'An extend operator can not give attribute \'a\', which its input has',
        ],
        [
          'a project without attributes',
          factory.createProject(source, []),
          'A project operator must keep at least one attribute',
        ],
        [
          'a project of a missing attribute',
          factory.createProject(source, [ 'b' ]),
          'A project operator can not keep attribute \'b\', which its input does not have',
        ],
        [
          'an equijoin of operands with a shared attribute',
          factory.createEqJoin(source, source, []),
          'The operands of an equijoin both have attribute \'a\'',
        ],
        [
          'an equijoin on missing attributes',
          factory.createEqJoin(source, otherSource, [[ 'b', 'a' ]]),
          'An equijoin can not join on \'b\' and \'a\', which are not attributes of its left and right operand',
        ],
        [
          'a constant relation with a tuple that lacks an attribute',
          factory.createRelation([ 'a', 'b' ], [{ a: DF.literal('1') }]),
          'The tuples of a constant relation must have a term for each of its attributes, once',
        ],
        [
          'a constant relation with a tuple with another attribute',
          factory.createRelation([ 'a' ], [{ b: DF.literal('1') }]),
          'The tuples of a constant relation must have a term for each of its attributes, once',
        ],
        [
          'a constant relation with a repeated attribute',
          factory.createRelation([ 'a', 'a' ], [{ a: DF.literal('1') }]),
          'The tuples of a constant relation must have a term for each of its attributes, once',
        ],
        [
          'a union without operands',
          factory.createUnion([]),
          'A union needs at least one operand',
        ],
        [
          'a union of operands with other attributes',
          factory.createUnion([ source, otherSource ]),
          'The operands of a union must have the same attributes',
        ],
        [
          'a union of operands with fewer attributes',
          factory.createUnion([ factory.createExtend(source, 'b', value), source ]),
          'The operands of a union must have the same attributes',
        ],
      ])('should reject %s', (_, operation, message) => {
        expect(() => getRmlSchema(operation)).toThrow(message);
        expect(() => lowerRmlOperation(operation, lowerContext)).toThrow(message);
        expect(() => lowerRmlDataset(factory.createProject(operation, [ 'a' ]), lowerContext)).toThrow(message);
      });

      it('should reject a source operator that gives its record attribute as a reference too', () => {
        expect(() => getRmlSchema(factory.createSource(logicalSource, { a: 'name' }, 'a')))
          .toThrow('A source operator can not give attribute \'a\' twice');
      });

      it('should accept a source operator without references', () => {
        const emptySource = factory.createSource(logicalSource, {});
        expect(getRmlSchema(emptySource)).toEqual(new Set());
        expect(lowerRmlOperation(emptySource, lowerContext)).toMatchObject({ references: []});
      });

      it('should reject the dataset of a relation without the quad attributes', () => {
        expect(() => lowerRmlDataset(source, lowerContext))
          .toThrow('The relation of an RDF dataset lacks the attributes subject, predicate, object, graph');
      });
    });
  });

  // The translation into the RML algebra does not import Comunica, so it has its own copies of what both need
  it('should share its default reference formulation and its language tags with the engine', () => {
    expect(RmlVocabulary.CSV).toBe(RML_REFERENCE_FORMULATION_CSV);
    expect(WELL_FORMED_LANGUAGE_TAG).toEqual(MAPPING_LANGUAGE_TAG);
  });
});
