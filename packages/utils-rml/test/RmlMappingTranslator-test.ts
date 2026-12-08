import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import type {
  IActionQuerySourceIdentify,
  IActorQuerySourceIdentifyOutput,
  MediatorQuerySourceIdentify,
} from '@comunica/bus-query-source-identify';
import { RML_REFERENCE_FORMULATION_CSV } from '@comunica/bus-resolve-mapping-source';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext } from '@comunica/core';
import type { IActionContext, IQuerySource } from '@comunica/types';
import { Algebra } from '@comunica/utils-algebra';
import type { IQuerySourceUnidentifiedLogicalSource } from '@comunica/utils-mapping';
import {
  KeysQueryParseMapping,
  MappingAlgebraFactory,
  WELL_FORMED_LANGUAGE_TAG as MAPPING_LANGUAGE_TAG,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { Parser } from 'n3';
import { DataFactory } from 'rdf-data-factory';
import { stringToTerm, termToString } from 'rdf-string';
import { identifyMappingSources } from '../lib/identifyMappingSources';
import { getRmlSchema, RmlAlgebra, RmlAlgebraFactory } from '../lib/rmlAlgebra';
import { RmlMappingTranslator } from '../lib/RmlMappingTranslator';
import { RmlVocabulary, WELL_FORMED_LANGUAGE_TAG } from '../lib/RmlVocabulary';
import { createRmlAlgebraContext, rmlToAlgebraBuilder } from '../lib/toRmlAlgebra';
import type { IRmlOptimizeContext } from '../lib/transformToSparql';
import { lowerRmlDataset, lowerRmlOperation, optimizeExpressions } from '../lib/transformToSparql';

const DF = new DataFactory();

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

/**
 * Parse a mapping into quads.
 * @param mapping The mapping.
 * @param mediaType The media type of the mapping.
 * @param baseIRI The base IRI of the mapping.
 * @return The quads, of which a fresh factory with a fixed prefix labels the blank nodes the same way in each parse.
 */
function parseMapping(mapping: string, mediaType = 'text/turtle', baseIRI?: string): RDF.Quad[] {
  return new Parser({
    factory: new DataFactory({ blankNodePrefix: 'df_' }),
    format: mediaType,
    baseIRI,
    blankNodePrefix: '',
  }).parse(mapping);
}

describe('RmlMappingTranslator', () => {
  let translator: RmlMappingTranslator;
  let context: IActionContext;

  /**
   * Translate the quads of a mapping into the RML algebra.
   * @param mappingQuads The quads of the mapping.
   * @return The RML algebra of the mapping.
   */
  function translateToRmlAlgebra(mappingQuads: RDF.Quad[]): RmlAlgebra.Operation {
    return rmlToAlgebraBuilder.build().readAndTranslateMapping(createRmlAlgebraContext({
      mappingQuads,
      dataFactory: DF,
      baseIRI: context.get(KeysInitQuery.baseIRI),
      mappingDirectory: context.get(KeysQueryParseMapping.mappingDirectory),
    }));
  }

  beforeEach(() => {
    translator = new RmlMappingTranslator();
    context = new ActionContext({ [KeysInitQuery.dataFactory.name]: DF });
  });

  describe('translateConstructs', () => {
    const mapping = `
@prefix rml: <http://w3id.org/rml/> .
<http://example.org/PersonMap>
  rml:logicalSource [ rml:source [ rml:root rml:MappingDirectory ; rml:path "people.csv" ] ] ;
  rml:subject <http://example.org/person> ;
  rml:predicateObjectMap [ rml:predicate <http://example.org/a> ; rml:object <http://example.org/b> ] .`;

    /**
     * Translate the mapping into the RML algebra, and get the URL of the source it reads.
     * @return The source URL of the source operator.
     */
    function translateSourceUrl(): string {
      let operation: RmlAlgebra.Operation = translateToRmlAlgebra(parseMapping(mapping));
      while ('input' in operation) {
        operation = Array.isArray(operation.input) ? operation.input[0] : operation.input;
      }
      return (<RmlAlgebra.Source> operation).logicalSource.sourceUrl;
    }

    it('should keep source paths in the mapping directory without a mapping directory', () => {
      expect(translateSourceUrl()).toBe('people.csv');
    });

    it('should resolve source paths against a mapping directory with a trailing slash', () => {
      context = context.set(KeysQueryParseMapping.mappingDirectory, 'file:///mappings/');
      expect(translateSourceUrl()).toBe('file:///mappings/people.csv');
    });

    it('should scope generated blank nodes, by the empty scope without a scope in the context', () => {
      // The mapping has no blank nodes itself, as their labels would change those of the static tests
      const blankNodeMapping = parseMapping(`
@prefix rml: <http://w3id.org/rml/> .
@prefix ex: <http://example.org/> .
ex:PersonMap rml:logicalSource ex:Source ; rml:subjectMap ex:SubjectMap ; rml:predicateObjectMap ex:ObjectMap .
ex:Source rml:source "people.csv" .
ex:SubjectMap rml:template "person {id}" ; rml:termType rml:BlankNode .
ex:ObjectMap rml:predicate ex:a ; rml:object ex:b .`);
      // The first argument of the blank node function is the scope
      const translateBlankNodeParts = (): string =>
        toStaticJson(translator.translateConstructs(blankNodeMapping, context)).replaceAll(/\s+/gu, ' ');
      expect(translateBlankNodeParts()).toContain('"name": "internal://blank", "args": [ "\\"\\"", {');
      context = context.set(KeysQueryParseMapping.blankNodeScope, 'scope');
      expect(translateBlankNodeParts()).toContain('"name": "internal://blank", "args": [ "\\"scope\\"", {');
    });

    it('should translate a mapping into constructs per normalized triples map, with SOURCE operations', () => {
      const constructs = translator.translateConstructs(parseMapping(mapping), context);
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
    });

    describe('with identified logical sources', () => {
      let mediateQuerySourceIdentify:
      jest.Mock<Promise<IActorQuerySourceIdentifyOutput>, [IActionQuerySourceIdentify]>;
      let mediatorQuerySourceIdentify: MediatorQuerySourceIdentify;

      beforeEach(() => {
        // An identified logical source is only described by what it was identified from
        mediateQuerySourceIdentify = jest.fn<Promise<IActorQuerySourceIdentifyOutput>, [IActionQuerySourceIdentify]>(
          async(action) => {
            const { value, referenceFormulation } =
              <IQuerySourceUnidentifiedLogicalSource> action.querySourceUnidentified;
            return { querySource: {
              source: <IQuerySource> <unknown> { referenceValue: value, referenceFormulation },
            }};
          },
        );
        mediatorQuerySourceIdentify = <MediatorQuerySourceIdentify> <unknown> { mediate: mediateQuerySourceIdentify };
      });

      it('should identify logical sources that read the same data once', async() => {
        const constructs = translator.translateConstructs(parseMapping(`
@prefix rml: <http://w3id.org/rml/> .
<http://example.org/PersonMap>
  rml:logicalSource [ rml:source "people.json" ; rml:referenceFormulation rml:JSONPath ; rml:iterator "$.a[*]" ] ;
  rml:subject <http://example.org/person> ;
  rml:predicateObjectMap [ rml:predicate <http://example.org/a> ; rml:object <http://example.org/b> ] .
<http://example.org/OtherPersonMap>
  rml:logicalSource [ rml:source "people.json" ; rml:referenceFormulation rml:JSONPath ; rml:iterator "$.b[*]" ] ;
  rml:subject <http://example.org/person> ;
  rml:predicateObjectMap [ rml:predicate <http://example.org/a> ; rml:object <http://example.org/c> ] .`), context);
        await identifyMappingSources(constructs, mediatorQuerySourceIdentify, context);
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

      it('should identify the logical sources of constructs, with the context of each', async() => {
        const constructs = translator.translateConstructs(parseMapping(mapping), context);
        const identified = await identifyMappingSources(
          constructs,
          mediatorQuerySourceIdentify,
          context,
          sourceUrl => context.set(KeysQueryParseMapping.mappingDirectory, sourceUrl),
        );
        expect(mediateQuerySourceIdentify).toHaveBeenCalledWith(expect.objectContaining({
          querySourceUnidentified: expect.objectContaining({
            context: context.set(KeysQueryParseMapping.mappingDirectory, 'people.csv'),
          }),
        }));
        expect(JSON.stringify(identified)).toContain('"scopedSource":{"source":{"referenceValue":"people.csv"');
        expect(identified.map(construct => construct.template))
          .toEqual(constructs.map(construct => construct.template));
      });
    });
  });

  describe('on the static tests', () => {
    const mappingExtensions = Object.keys(STATICS_MAPPING_MEDIA_TYPES);

    /**
     * Parse the mapping of a static test, in the media type of its extension.
     * @param mappingPath The path of the mapping.
     * @return The quads of the mapping.
     */
    function parseStaticMapping(mappingPath: string): RDF.Quad[] {
      const mediaType = STATICS_MAPPING_MEDIA_TYPES[extname(mappingPath)];
      return parseMapping(readFileSync(mappingPath, 'utf8'), mediaType, STATICS_BASE_IRI);
    }

    beforeEach(() => {
      context = context
        .set(KeysInitQuery.baseIRI, STATICS_BASE_IRI)
        .set(KeysQueryParseMapping.mappingDirectory, STATICS_MAPPING_DIRECTORY);
    });

    it.each(listStatics('valid', mappingExtensions))('should translate, lower and optimize %s', (
      _,
      path,
      expectedPath,
    ) => {
      const rmlAlgebra = translateToRmlAlgebra(parseStaticMapping(path));
      expectStaticJson(rmlAlgebra, `${expectedPath}.rml.json`);
      expectStaticJson(lowerRmlDataset(rmlAlgebra, lowerContext), `${expectedPath}.lowered.json`);
      const constructs = translator.translateConstructs(parseStaticMapping(path), context);
      expectStaticJson(constructs, `${expectedPath}.sparql.json`);
    });

    it.each(listStatics('invalid', mappingExtensions))('should reject %s', (_, path, expectedPath) => {
      let error: unknown;
      try {
        translator.translateConstructs(parseStaticMapping(path), context);
      } catch (thrown: unknown) {
        error = thrown;
      }
      expectStaticError(error, expectedPath);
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
