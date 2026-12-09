import { join } from 'node:path';
import type { MediatorRdfParseHandle } from '@comunica/bus-rdf-parse';
import { RML_REFERENCE_FORMULATION_CSV } from '@comunica/bus-resolve-mapping-source';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import { KeysQueryParseMapping } from '@comunica/utils-mapping';
import { lowerRmlDataset, MappingAlgebraFactory, RmlAlgebra, RmlVocabulary } from '@traqula/algebra-rml-alpha';
import { DataFactory } from 'rdf-data-factory';
import {
  expectStaticJson,
  listStatics,
  parseMapping,
  parseStaticMapping,
  readStaticOperation,
  STATICS_BASE_IRI,
  STATICS_MAPPING_DIRECTORY,
  STATICS_MAPPING_EXTENSIONS,
  toStaticJson,
  withExpectedResult,
} from '../../traqula-algebra-rml-alpha/test/staticsUtil';
import { ActorQueryParseRml } from '../lib/ActorQueryParseRml';
import type { IRmlOptimizeContext } from '../lib/optimizeExpressions';
import { optimizeExpressions } from '../lib/optimizeExpressions';

const DF = new DataFactory();

/**
 * The context to lower and optimize the static RML algebra with.
 */
const optimizeContext: IRmlOptimizeContext = {
  dataFactory: DF,
  algebraFactory: new MappingAlgebraFactory(DF),
  blankNodeScope: '',
};

/**
 * The directory of the expected results of the static tests, of which the mappings and the RML algebra are those of
 * the static tests of the RML algebra package.
 */
const STATICS_DIRECTORY = join(__dirname, 'statics');

describe('ActorQueryParseRml', () => {
  let actor: ActorQueryParseRml;
  let context: IActionContext;

  beforeEach(() => {
    const mediatorRdfParse: Pick<MediatorRdfParseHandle, 'mediate'> = { mediate: jest.fn() };
    actor = new ActorQueryParseRml({
      name: 'actor',
      bus: new Bus({ name: 'bus' }),
      mediatorRdfParse: <MediatorRdfParseHandle> mediatorRdfParse,
    });
    context = new ActionContext({ [KeysInitQuery.dataFactory.name]: DF });
  });

  describe('translateConstructs', () => {
    const mapping = `
@prefix rml: <http://w3id.org/rml/> .
<http://example.org/PersonMap>
  rml:logicalSource [ rml:source [ rml:root rml:MappingDirectory ; rml:path "people.csv" ] ] ;
  rml:subject <http://example.org/person> ;
  rml:predicateObjectMap [ rml:predicate <http://example.org/a> ; rml:object <http://example.org/b> ] .`;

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
        toStaticJson(actor.translateConstructs(blankNodeMapping, context)).replaceAll(/\s+/gu, ' ');
      expect(translateBlankNodeParts()).toContain('"name": "internal://blank", "args": [ "\\"\\"", {');
      context = context.set(KeysQueryParseMapping.blankNodeScope, 'scope');
      expect(translateBlankNodeParts()).toContain('"name": "internal://blank", "args": [ "\\"scope\\"", {');
    });

    it('should translate a mapping into constructs per normalized triples map, with SOURCE operations', () => {
      const constructs = actor.translateConstructs(parseMapping(mapping), context);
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

    it('should resolve source paths against the mapping directory of the context', () => {
      context = context.set(KeysQueryParseMapping.mappingDirectory, 'file:///mappings/');
      expect(JSON.stringify(actor.translateConstructs(parseMapping(mapping), context)))
        .toContain('"sourceUrl":"file:///mappings/people.csv"');
    });

    it.each(withExpectedResult(
      listStatics('valid', STATICS_MAPPING_EXTENSIONS, STATICS_DIRECTORY),
      '.sparql.json',
    ))('should translate %s', (
      _,
      path,
      expectedPath,
    ) => {
      context = context
        .set(KeysInitQuery.baseIRI, STATICS_BASE_IRI)
        .set(KeysQueryParseMapping.mappingDirectory, STATICS_MAPPING_DIRECTORY);
      expectStaticJson(actor.translateConstructs(parseStaticMapping(path), context), `${expectedPath}.sparql.json`);
    });
  });

  // The RML algebra package does not import Comunica, so it has its own default reference formulation
  it('should share its default reference formulation with the reference formulation actors', () => {
    expect(RmlVocabulary.CSV).toBe(RML_REFERENCE_FORMULATION_CSV);
  });
});

describe('optimizeExpressions', () => {
  it.each(withExpectedResult(
    listStatics('lowering', [ '.rml.json' ], STATICS_DIRECTORY),
    '.sparql.json',
  ))('should rewrite the functions of %s', (
    _,
    path,
    expectedPath,
  ) => {
    const constructs = lowerRmlDataset(readStaticOperation(path), optimizeContext)
      .map(construct => optimizeExpressions(construct, optimizeContext));
    expectStaticJson(constructs, `${expectedPath}.sparql.json`);
  });
});
