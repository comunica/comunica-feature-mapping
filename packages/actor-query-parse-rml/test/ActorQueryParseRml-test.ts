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
import { getOutermostConstructs, KeysQueryParseMapping } from '@comunica/utils-mapping';
import { toSparqlWithMappingSources } from '@traqula/algebra-rml-alpha';
import arrayifyStream from 'arrayify-stream';
import { Parser } from 'n3';
import { DataFactory } from 'rdf-data-factory';
import { Readable } from 'readable-stream';
import { ActorQueryParseRml } from '../lib/ActorQueryParseRml';
import { createMediatorFunctionFactory, createMediatorResolveMappingSource } from './mappingFactMediators';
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
      mediatorResolveMappingSource: createMediatorResolveMappingSource(),
      mediatorFunctionFactory: createMediatorFunctionFactory(),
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
    /**
     * Create a mapping with a referencing object map that joins a logical source with itself on `city`.
     * @param referenceFormulation The reference formulation of the logical source, as Turtle.
     * @param joinCondition The properties of the join condition, as Turtle.
     * @return The mapping.
     */
    function joinMapping(referenceFormulation: string, joinCondition: string): string {
      return `
@prefix rml: <http://w3id.org/rml/> .
@prefix ex: <http://example.org/> .
ex:Source rml:source "people" ; rml:referenceFormulation ${referenceFormulation} .
ex:PersonMap rml:logicalSource ex:Source ;
  rml:subjectMap [ rml:template "http://example.org/person/{id}" ] ;
  rml:predicateObjectMap [ rml:predicate ex:sameCity ; rml:objectMap [
    rml:parentTriplesMap ex:CityMap ; rml:joinCondition [ ${joinCondition} ] ] ] .
ex:CityMap rml:logicalSource ex:Source ;
  rml:subjectMap [ rml:template "http://example.org/city/{city}" ] .`;
    }

    /**
     * Translate the first construct of the referencing object map of {@link joinMapping}.
     * @param referenceFormulation The reference formulation of the logical source, as Turtle.
     * @param joinCondition The properties of the join condition, as Turtle, which joins on the references by default.
     * @return The construct of the default graph, as SPARQL with SOURCE operations.
     */
    async function translateJoin(
      referenceFormulation: string,
      joinCondition = 'rml:child "city" ; rml:parent "city"',
    ): Promise<string> {
      const { operation } = await actor.run(createAction(joinMapping(referenceFormulation, joinCondition)));
      return getOutermostConstructs(operation)
        .map(construct => toSparqlWithMappingSources(construct))
        .find(query => query.includes('sameCity'))!;
    }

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

    it('should rewrite a join key over CSV into a copy, by what CSV and to-literal declare', async() => {
      const query = await translateJoin('rml:CSV');
      // The parent reads the column once, for its subject and for its join key
      expect(query.match(/"city" \./gu)).toHaveLength(2);
      // The join keys are the values themselves
      expect(query).toContain('BIND( ?a1 AS ?a4 )');
      expect(query).toContain('BIND( ?a2 AS ?a5 )');
    });

    it('should bind the hole of a join key of a template, by the shape that to-literal declares', async() => {
      const template = (property: string): string => `rml:${property} [ rml:template "city {city}" ]`;
      const query = await translateJoin('rml:CSV', `${template('childMap')} ; ${template('parentMap')}`);
      // Both operands construct the key `city {city}`, and they agree on it exactly if they agree on the city
      expect(query.match(/"city "\^\^xsd:string , \?a\d \) AS \?a\d/gu)).toHaveLength(2);
      // So both also bind the city, which is a copy of the value over CSV, and join on it too
      expect(query).toContain('BIND( ?a1 AS ?keyPart0 )');
      expect(query).toContain('BIND( ?a2 AS ?keyPart0 )');
    });

    it('should keep a join key of a template with several references, which can be equal for other values', async() => {
      const template = (property: string): string => `rml:${property} [ rml:template "{city}-{id}" ]`;
      const query = await translateJoin('rml:CSV', `${template('childMap')} ; ${template('parentMap')}`);
      expect(query).not.toContain('keyPart');
    });

    it('should rewrite a join key over JSONPath into a string value, as JSONPath declares nothing', async() => {
      const query = await translateJoin('rml:JSONPath');
      // The parent reads the query twice, as it can select several values
      expect(query.match(/"city" \./gu)).toHaveLength(3);
      // The to-literal function still declares its xsd:string of one part to be a STR, which is kept for values
      // that are not all xsd:string literals
      expect(query).toContain('BIND( STR( ?a1 ) AS ?a4 )');
      expect(query).toContain('BIND( STR( ?a3 ) AS ?a5 )');
    });

    it('should not rewrite by a reference formulation without resolver, which declares nothing', async() => {
      const query = await translateJoin('<http://example.org/Unknown>');
      expect(query.match(/"city" \./gu)).toHaveLength(3);
      expect(query).toContain('BIND( STR( ?a3 ) AS ?a5 )');
    });

    it('should keep the calls of functions that declare nothing, or that no actor provides', async() => {
      const algebraFactory = new AlgebraFactory(DF);
      const x = algebraFactory.createTermExpression(DF.variable('x'));
      const calls = [ 'http://example.org/opaque', 'http://example.org/unknown' ]
        .map(name => algebraFactory.createNamedExpression(DF.namedNode(name), [ x ]));
      const operations = calls
        .map(call => algebraFactory.createExtend(algebraFactory.createBgp([]), DF.variable('y'), call));
      const simplifyFunctionCall = await actor.createFunctionCallSimplifier(operations, context, algebraFactory);
      expect(calls.map(call => simplifyFunctionCall(call.name.value, call.args))).toEqual([ undefined, undefined ]);
      const describeCallShape = await actor.createCallShapeDescriber(operations, context, algebraFactory);
      expect(calls.map(call => describeCallShape(call.name.value, call.args))).toEqual([ undefined, undefined ]);
    });

    it('should reject a mapping that is not valid', async() => {
      await expect(actor.run(createAction('<http://example.org/a> <http://w3id.org/rml/subject> "literal" .')))
        .rejects.toThrow('The constant Literal "literal" is not allowed as RML subject');
    });
  });
});
