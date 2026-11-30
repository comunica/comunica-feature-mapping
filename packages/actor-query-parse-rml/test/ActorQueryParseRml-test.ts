import { ActorQueryParse } from '@comunica/bus-query-parse';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import { Algebra, AlgebraFactory } from '@comunica/utils-algebra';
import type { RmlLogicalSource, RmlLogicalSourceReference } from '@comunica/utils-rml';
import {
  FUNCTION_INTERNAL_BLANK_NODE,
  FUNCTION_RML_TO_IRI,
  KeysQueryParseRml,
  RmlAlgebraFactory,
} from '@comunica/utils-rml';
import type * as RDF from '@rdfjs/types';
import arrayifyStream from 'arrayify-stream';
import { Parser } from 'n3';
import { DataFactory } from 'rdf-data-factory';
import { Readable } from 'readable-stream';
import { ActorQueryParseRml } from '../lib/ActorQueryParseRml';
import '@comunica/utils-jest';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
const RAF = new RmlAlgebraFactory();

const PREFIXES = `
@prefix rml: <http://w3id.org/rml/> .
@prefix ex: <http://example.org/> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
`;
const LOGICAL_SOURCE = `rml:logicalSource [ rml:source "people.csv" ]`;
const SUBJECT_MAP = `rml:subjectMap [ rml:template "http://example.org/person/{id}" ]`;
const PREDICATE_OBJECT_MAP = `rml:predicateObjectMap [ rml:predicate ex:a ; rml:object ex:b ]`;

const term = AF.createTermExpression.bind(AF);
const variable = (name: string): Algebra.Expression => term(DF.variable(name));
const literal = (value: string): Algebra.Expression => term(DF.literal(value));
const iri = (value: string): Algebra.Expression => term(DF.namedNode(value));
const operator = AF.createOperatorExpression.bind(AF);
function named(name: string, args: Algebra.Expression[]): Algebra.Expression {
  return AF.createNamedExpression(DF.namedNode(name), args);
}
const str = (name: string): Algebra.Expression => operator('str', [ variable(name) ]);
/**
 * The call of the to-iri function, with parts that are fixed text or the variable of a reference.
 */
function templateIri(parts: (string | { reference: string })[], baseIRI = '', encoding = 'iri'): Algebra.Expression {
  return named(FUNCTION_RML_TO_IRI, [
    literal(baseIRI),
    literal(encoding),
    ...parts.map(part => (typeof part === 'string' ? literal(part) : variable(part.reference))),
  ]);
}
function bound(...names: string[]): Algebra.Expression {
  return names
    .map(name => operator('bound', [ variable(name) ]))
    .reduce((left, right) => operator('&&', [ left, right ]));
}
function reference(name: string, referenceExpression: string): RmlLogicalSourceReference {
  return { variable: DF.variable(name), reference: referenceExpression };
}
const DEFAULT_GRAPH_EXPRESSION = term(DF.defaultGraph());
function personIri(baseIRI = ''): Algebra.Expression {
  return templateIri([ 'http://example.org/person/', { reference: 'reference0' }], baseIRI);
}
const CSV = 'http://w3id.org/rml/CSV';

type QuadPosition = 'subject' | 'predicate' | 'object' | 'graph';

describe('ActorQueryParseRml', () => {
  let actor: ActorQueryParseRml;
  let context: IActionContext;
  let mediatorRdfParse: any;

  /**
   * Translate the given triples maps, and unwrap the constructs below the root distinct and, if any, union.
   * @return The logical sources or joins below the extends, and per quad pattern the expressions generating its terms.
   */
  async function translate(triplesMaps: string, baseIRI?: string): Promise<{
    inputs: Algebra.Operation[];
    quads: Record<QuadPosition, Algebra.Expression>[];
  }> {
    const { operation } = await actor.run({ query: `${PREFIXES}${triplesMaps}`, baseIRI, context });
    const { input: root } = <Algebra.Distinct> operation;
    const constructs = <Algebra.Construct[]>
      (root.type === Algebra.Types.UNION ? (<Algebra.Union> root).input : [ root ]);
    const inputs: Algebra.Operation[] = [];
    const quads = constructs.flatMap((construct) => {
      const expressions: Record<string, Algebra.Expression> = {};
      let { input } = construct;
      while (input.type === Algebra.Types.EXTEND) {
        const extend = <Algebra.Extend> input;
        expressions[extend.variable.value] = extend.expression;
        input = extend.input;
      }
      inputs.push(input);
      const getExpression = (patternTerm: RDF.Term): Algebra.Expression =>
        (patternTerm.termType === 'Variable' ? expressions[patternTerm.value] ?? term(patternTerm) : term(patternTerm));
      return construct.template.map(({ subject, predicate, object, graph }) => ({
        subject: getExpression(subject),
        predicate: getExpression(predicate),
        object: getExpression(object),
        graph: getExpression(graph),
      }));
    });
    return { inputs, quads };
  }

  beforeEach(() => {
    mediatorRdfParse = {
      mediate: jest.fn(async(action: any) => {
        const turtle = (await arrayifyStream(action.handle.data)).join('');
        return { handle: { data: Readable.from(new Parser({ factory: DF }).parse(turtle)) }};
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
    it('should translate a triples map into a construct over its logical source', async() => {
      const { operation } = await actor.run({
        query: `${PREFIXES}
ex:PersonMap ${LOGICAL_SOURCE} ; ${SUBJECT_MAP} ;
  rml:predicateObjectMap [ rml:predicate ex:name ; rml:objectMap [ rml:reference "name" ] ] .`,
        baseIRI: 'http://base.org/',
        context,
      });

      expect(mediatorRdfParse.mediate).toHaveBeenCalledWith(expect.objectContaining({
        handle: expect.objectContaining({ metadata: { baseIRI: 'http://base.org/' }}),
        handleMediaType: 'text/turtle',
      }));
      const subject = DF.variable('term0');
      const object = DF.variable('reference1');
      let quadsOperation: Algebra.Operation = RAF.createRmlLogicalSource('people.csv', CSV, [
        reference('reference0', 'id'),
        reference('reference1', 'name'),
      ]);
      quadsOperation = AF.createExtend(quadsOperation, subject, personIri('http://base.org/'));
      expect(operation).toEqual(AF.createDistinct(AF.createConstruct(
        quadsOperation,
        [ AF.createPattern(subject, DF.namedNode('http://example.org/name'), object, DF.defaultGraph()) ],
      )));
    });

    it('should parse the mapping in the media type of the context', async() => {
      context = context.set(KeysQueryParseRml.mappingMediaType, 'application/ld+json');
      await translate(`ex:PersonMap ${LOGICAL_SOURCE} ; ${SUBJECT_MAP} ; ${PREDICATE_OBJECT_MAP} .`);

      expect(mediatorRdfParse.mediate).toHaveBeenCalledWith(expect.objectContaining({
        handleMediaType: 'application/ld+json',
      }));
    });

    it('should read the logical source', async() => {
      const { inputs: [ input ] } = await translate(`
ex:PersonMap ${SUBJECT_MAP} ; ${PREDICATE_OBJECT_MAP} ;
  rml:logicalSource [ rml:source [ rml:path "people.xml" ] ; rml:referenceFormulation rml:XPath ; rml:iterator "//p" ] .`);
      expect(input).toEqual(RAF.createRmlLogicalSource(
        'people.xml',
        'http://w3id.org/rml/XPath',
        [ reference('reference0', 'id') ],
        '//p',
      ));
    });

    it('should resolve source paths against the mapping directory', async() => {
      context = context.set(KeysQueryParseRml.mappingDirectory, 'file:///mappings/');
      const { inputs } = await translate(`
ex:PersonMap ${LOGICAL_SOURCE} ; ${SUBJECT_MAP} ; ${PREDICATE_OBJECT_MAP} .
ex:CityMap ${SUBJECT_MAP} ; ${PREDICATE_OBJECT_MAP} ;
  rml:logicalSource [ rml:source [ rml:path "cities.csv" ; rml:root rml:MappingDirectory ] ] .
ex:CountryMap ${SUBJECT_MAP} ; ${PREDICATE_OBJECT_MAP} ;
  rml:logicalSource [ rml:source [ rml:path "countries.csv" ; rml:root rml:CurrentWorkingDirectory ] ] .`);
      expect(inputs.map(input => (<RmlLogicalSource> input).sourceUrl))
        .toEqual([ 'file:///mappings/cities.csv', 'countries.csv', 'file:///mappings/people.csv' ]);
    });

    it('should resolve source paths against a mapping directory without trailing slash', async() => {
      context = context.set(KeysQueryParseRml.mappingDirectory, 'file:///mappings');
      const { inputs: [ input ] } = await translate(`
ex:PersonMap ${LOGICAL_SOURCE} ; ${SUBJECT_MAP} ; ${PREDICATE_OBJECT_MAP} .`);
      expect((<RmlLogicalSource> input).sourceUrl).toBe('file:///mappings/people.csv');
    });

    it('should reject a source root other than the mapping or current working directory', async() => {
      await expect(translate(`
ex:PersonMap ${SUBJECT_MAP} ; rml:logicalSource [ rml:source [ rml:path "people.csv" ; rml:root "/data" ] ] .`))
        .rejects.toThrow(`The RML source root '/data' is not supported`);
    });

    it('should translate every kind of term map', async() => {
      const { inputs, quads } = await translate(`
ex:PersonMap ${LOGICAL_SOURCE} ; rml:subject ex:subject ;
  rml:predicateObjectMap [
    rml:predicateMap [ rml:reference "property" ; rml:termType rml:IRI ] ;
    rml:object ex:shortcut ;
    rml:objectMap [ rml:constant "constant" ; rml:termType rml:Literal ] ;
    rml:objectMap [ rml:reference "age" ] ;
    rml:objectMap [ rml:reference "age" ; rml:datatype xsd:integer ] ;
    rml:objectMap [ rml:template "{name}" ; rml:language "en" ] ;
    rml:objectMap [ rml:template "{id} {name}" ; rml:termType rml:Literal ] ;
    rml:objectMap [ rml:template "address {id}" ; rml:termType rml:BlankNode ] ;
    rml:objectMap [ rml:template "http://example.org/static" ] ;
    rml:objectMap [ rml:template "http://example.org/{id}" ; rml:termType rml:URI ] ;
    rml:objectMap [ rml:reference "homepage" ; rml:termType rml:UnsafeIRI ] ;
    rml:objectMap [ rml:reference "age" ; rml:datatypeMap [ rml:template "http://example.org/{type}" ] ] ;
    rml:objectMap [ rml:reference "name" ; rml:languageMap [ rml:reference "language" ] ] ;
  ] .`);

      // All quads are generated from a single read of the logical source
      expect(inputs).toHaveLength(1);
      for (const quad of quads) {
        expect(quad.subject).toEqual(iri('http://example.org/subject'));
        expect(quad.predicate).toEqual(templateIri([{ reference: 'reference0' }], '', 'none'));
        expect(quad.graph).toEqual(DEFAULT_GRAPH_EXPRESSION);
      }
      expect(quads.map(quad => quad.object)).toEqual([
        iri('http://example.org/shortcut'),
        literal('constant'),
        variable('reference1'),
        operator('strdt', [ str('reference1'), iri('http://www.w3.org/2001/XMLSchema#integer') ]),
        operator('strlang', [ str('reference2'), literal('en') ]),
        operator('concat', [ str('reference3'), literal(' '), str('reference2') ]),
        named(FUNCTION_INTERNAL_BLANK_NODE, [ operator('concat', [ literal('address '), str('reference3') ]) ]),
        templateIri([ 'http://example.org/static' ]),
        templateIri([ 'http://example.org/', { reference: 'reference3' }], '', 'uri'),
        operator('iri', [ str('reference4') ]),
        operator('strdt', [
          str('reference1'),
          templateIri([ 'http://example.org/', { reference: 'reference5' }]),
        ]),
        operator('strlang', [ str('reference2'), str('reference6') ]),
      ]);
    });

    it('should bind a constant blank node to a variable', async() => {
      const { quads: [ quad ] } = await translate(`
ex:PersonMap ${LOGICAL_SOURCE} ; ${SUBJECT_MAP} ; rml:predicateObjectMap [ rml:predicate ex:a ; rml:object _:constant ] .`);
      // The translate helper resolves the variable of the pattern to the expression of its extend
      expect((<Algebra.TermExpression> quad.object).term.termType).toBe('BlankNode');
    });

    it('should translate classes and graphs', async() => {
      const { quads } = await translate(`
ex:PersonMap ${LOGICAL_SOURCE} ;
  rml:subjectMap [ rml:template "http://example.org/person/{id}" ; rml:class ex:Person ; rml:graph ex:subjectGraph ] ;
  rml:predicateObjectMap [
    rml:predicate ex:a ; rml:object ex:b ;
    rml:graphMap [ rml:template "http://example.org/graph/{id}" ] ;
    rml:graph rml:defaultGraph ;
  ] .`);

      expect(quads.map(quad => quad.object)).toEqual([
        iri('http://example.org/Person'),
        iri('http://example.org/b'),
        iri('http://example.org/b'),
        iri('http://example.org/b'),
      ]);
      expect(quads.map(quad => quad.graph)).toEqual([
        iri('http://example.org/subjectGraph'),
        iri('http://example.org/subjectGraph'),
        DEFAULT_GRAPH_EXPRESSION,
        templateIri([ 'http://example.org/graph/', { reference: 'reference0' }]),
      ]);
      expect(quads[0].predicate).toEqual(iri('http://www.w3.org/1999/02/22-rdf-syntax-ns#type'));
    });

    it('should resolve generated IRIs against the base IRI of the triples map', async() => {
      const { quads: [ quad ] } = await translate(`
ex:PersonMap ${LOGICAL_SOURCE} ; ${SUBJECT_MAP} ; rml:baseIRI <http://triples-map.org/> ;
  ${PREDICATE_OBJECT_MAP} .`, 'http://base.org/');
      expect(quad.subject).toEqual(personIri('http://triples-map.org/'));
    });

    it('should join a parent triples map on its join conditions', async() => {
      const { inputs: [ input ], quads: [ quad ] } = await translate(`
ex:PersonMap ${LOGICAL_SOURCE} ; ${SUBJECT_MAP} ;
  rml:predicateObjectMap [ rml:predicate ex:livesIn ; rml:objectMap [
    rml:parentTriplesMap ex:CityMap ;
    rml:joinCondition [ rml:child "city" ; rml:parent "name" ] ;
    rml:joinCondition [
      rml:childMap [ rml:template "{country}-{id}" ] ;
      rml:parentMap [ rml:constant "BE-1" ] ;
    ] ;
  ] ] .
ex:CityMap rml:logicalSource [ rml:source "cities.csv" ] ;
  rml:subjectMap [ rml:template "http://example.org/{name}/{population}" ] .`);

      const joinVariables = [ DF.variable('joinValue0'), DF.variable('joinValue1') ];
      let child: Algebra.Operation = RAF.createRmlLogicalSource('people.csv', CSV, [
        reference('reference0', 'id'),
        reference('reference1', 'city'),
        reference('reference2', 'country'),
      ]);
      child = AF.createExtend(child, joinVariables[0], str('reference1'));
      child = AF.createExtend(
        child,
        joinVariables[1],
        operator('concat', [ str('reference2'), literal('-'), str('reference0') ]),
      );
      let parent: Algebra.Operation = RAF.createRmlLogicalSource('cities.csv', CSV, [
        reference('parentReference0', 'name'),
        reference('parentReference1', 'population'),
      ]);
      parent = AF.createExtend(parent, joinVariables[0], str('parentReference0'));
      parent = AF.createExtend(parent, joinVariables[1], literal('BE-1'));
      expect(input).toEqual(AF.createJoin([
        AF.createFilter(child, bound('joinValue0', 'joinValue1')),
        AF.createFilter(parent, bound('joinValue0', 'joinValue1')),
      ]));
      expect(quad.subject).toEqual(personIri());
      expect(quad.object).toEqual(templateIri([
        'http://example.org/',
        { reference: 'parentReference0' },
        '/',
        { reference: 'parentReference1' },
      ]));
    });

    it('should read a parent triples map without join conditions from the same logical source', async() => {
      const { inputs: [ input ], quads: [ quad ] } = await translate(`
ex:PersonMap ${LOGICAL_SOURCE} ; ${SUBJECT_MAP} ;
  rml:predicateObjectMap [ rml:predicate ex:livesIn ; rml:objectMap [ rml:parentTriplesMap ex:CityMap ] ] .
ex:CityMap ${LOGICAL_SOURCE} ; rml:subjectMap [ rml:template "http://example.org/city/{city}" ] .`);

      expect(input).toEqual(RAF.createRmlLogicalSource('people.csv', CSV, [
        reference('reference0', 'id'),
        reference('reference1', 'city'),
      ]));
      expect(quad.object).toEqual(
        templateIri([ 'http://example.org/city/', { reference: 'reference1' }]),
      );
    });

    it('should join a parent triples map of another logical source without join conditions', async() => {
      const { inputs: [ input ] } = await translate(`
ex:PersonMap ${LOGICAL_SOURCE} ; ${SUBJECT_MAP} ;
  rml:predicateObjectMap [ rml:predicate ex:livesIn ; rml:objectMap [ rml:parentTriplesMap ex:CityMap ] ] .
ex:CityMap rml:logicalSource [ rml:source "cities.csv" ] ;
  rml:subjectMap [ rml:template "http://example.org/city/{city}" ] .`);

      expect(input).toEqual(AF.createJoin([
        RAF.createRmlLogicalSource('people.csv', CSV, [ reference('reference0', 'id') ]),
        RAF.createRmlLogicalSource('cities.csv', CSV, [ reference('parentReference0', 'city') ]),
      ]));
    });

    it('should translate a triples map without predicate-object maps into no quads', async() => {
      const query = `${PREFIXES}ex:PersonMap ${LOGICAL_SOURCE} ; ${SUBJECT_MAP} .`;
      const { operation } = await actor.run({ query, context });
      expect(operation).toEqual(AF.createDistinct(AF.createConstruct(AF.createValues([], []), [])));
    });

    it('should reject unsupported properties', async() => {
      await expect(translate(`
ex:PersonMap ${LOGICAL_SOURCE} ; ${SUBJECT_MAP} ; rml:logicalTarget [] .`))
        .rejects.toThrow('The RML property <http://w3id.org/rml/logicalTarget> is not supported');
    });

    it('should reject a mapping without triples maps', async() => {
      await expect(translate('ex:a ex:b ex:c .')).rejects
        .toThrow('The RML mapping has no triples map with a <http://w3id.org/rml/logicalSource>');
    });

    it('should reject a triples map without exactly one subject map', async() => {
      await expect(translate(`ex:PersonMap ${LOGICAL_SOURCE} .`))
        .rejects.toThrow('Expected exactly one subject map on the RML triples map http://example.org/PersonMap');
      await expect(translate(`ex:PersonMap ${LOGICAL_SOURCE} ; ${SUBJECT_MAP} ; rml:subject ex:a .`))
        .rejects.toThrow('Expected exactly one subject map on the RML triples map http://example.org/PersonMap');
    });

    it('should reject a term map without exactly one constant, reference or template', async() => {
      await expect(translate(`ex:PersonMap ${LOGICAL_SOURCE} ; rml:subjectMap ex:SubjectMap .`)).rejects
        .toThrow('Expected exactly one constant, reference or template on the RML map http://example.org/SubjectMap');
      await expect(translate(`
ex:PersonMap ${LOGICAL_SOURCE} ; rml:subjectMap ex:SubjectMap .
ex:SubjectMap rml:reference "id" ; rml:template "http://example.org/{id}" .`)).rejects
        .toThrow('Expected exactly one constant, reference or template on the RML map http://example.org/SubjectMap');
    });

    it('should reject a class that is not an IRI', async() => {
      await expect(translate(`
ex:PersonMap ${LOGICAL_SOURCE} ; rml:subjectMap [ rml:template "http://example.org/person/{id}" ; rml:class "Person" ] .`))
        .rejects.toThrow(`The RML class Literal 'Person' is not an IRI`);
    });

    it('should reject term map properties on a referencing object map', async() => {
      await expect(translate(`
ex:PersonMap ${LOGICAL_SOURCE} ; ${SUBJECT_MAP} ; rml:predicateObjectMap [
  rml:predicate ex:livesIn ; rml:objectMap ex:CityObjectMap ] .
ex:CityObjectMap rml:parentTriplesMap ex:CityMap ; rml:datatype xsd:string .
ex:CityMap ${LOGICAL_SOURCE} ; rml:subjectMap [ rml:template "http://example.org/city/{city}" ] .`)).rejects.toThrow(
        'The RML property <http://w3id.org/rml/datatype> is not supported on the referencing object map ' +
        'http://example.org/CityObjectMap',
      );
    });

    it('should reject join conditions on an object map without a parent triples map', async() => {
      await expect(translate(`
ex:PersonMap ${LOGICAL_SOURCE} ; ${SUBJECT_MAP} ; rml:predicateObjectMap [
  rml:predicate ex:livesIn ; rml:objectMap ex:CityObjectMap ] .
ex:CityObjectMap rml:reference "city" ; rml:joinCondition [ rml:child "city" ; rml:parent "name" ] .`)).rejects.toThrow(
        'The RML property <http://w3id.org/rml/joinCondition> is not supported on the object map ' +
        'http://example.org/CityObjectMap without a <http://w3id.org/rml/parentTriplesMap>',
      );
    });

    it('should reject an invalid template while reading the mapping', async() => {
      await expect(translate(`ex:PersonMap ${LOGICAL_SOURCE} ; rml:subjectMap [ rml:template "http://example.org/{id" ] .`))
        .rejects.toThrow(`Unclosed '{' in the RML template 'http://example.org/{id'`);
    });

    it('should reject a datatype or language on a term map that does not generate literals', async() => {
      await expect(translate(`
ex:PersonMap ${LOGICAL_SOURCE} ; ${SUBJECT_MAP} ; rml:predicateObjectMap [
  rml:predicate ex:knows ; rml:objectMap ex:FriendMap ] .
ex:FriendMap rml:template "http://example.org/{friend}" ; rml:termType rml:IRI ; rml:language "en" .`)).rejects.toThrow(
        'Expected no datatype or language on the RML term map http://example.org/FriendMap of term type <http://w3id.org/rml/IRI>',
      );
    });

    it('should reject a datatype or language on a term map that is not an object map', async() => {
      await expect(translate(`
ex:PersonMap ${LOGICAL_SOURCE} ; rml:subjectMap ex:SubjectMap .
ex:SubjectMap rml:template "http://example.org/{id}" ; rml:language "en" .`)).rejects.toThrow(
        'The RML property <http://w3id.org/rml/language> is not supported on the subject map http://example.org/SubjectMap',
      );
      await expect(translate(`
ex:PersonMap ${LOGICAL_SOURCE} ; ${SUBJECT_MAP} ; rml:predicateObjectMap [
  rml:predicate ex:name ; rml:objectMap [ rml:reference "name" ; rml:languageMap ex:LanguageMap ] ] .
ex:LanguageMap rml:reference "language" ; rml:datatype xsd:string .`)).rejects.toThrow(
        'The RML property <http://w3id.org/rml/datatype> is not supported on the language map http://example.org/LanguageMap',
      );
    });

    it('should reject a datatype or language map that refers back to itself', async() => {
      await expect(translate(`
ex:PersonMap ${LOGICAL_SOURCE} ; ${SUBJECT_MAP} ; rml:predicateObjectMap [
  rml:predicate ex:name ; rml:objectMap ex:NameMap ] .
ex:NameMap rml:reference "name" ; rml:datatypeMap ex:NameMap .`)).rejects.toThrow(
        'The RML property <http://w3id.org/rml/datatypeMap> is not supported on the datatype map http://example.org/NameMap',
      );
      await expect(translate(`
ex:PersonMap ${LOGICAL_SOURCE} ; ${SUBJECT_MAP} ; rml:predicateObjectMap [
  rml:predicate ex:name ; rml:objectMap ex:NameMap ] .
ex:NameMap rml:reference "name" ; rml:datatypeMap ex:DatatypeMap .
ex:DatatypeMap rml:reference "datatype" ; rml:languageMap ex:NameMap .`)).rejects.toThrow(
        'The RML property <http://w3id.org/rml/languageMap> is not supported on the datatype map http://example.org/DatatypeMap',
      );
    });

    it('should reject a predicate-object map without predicate or object', async() => {
      await expect(translate(`
ex:PersonMap ${LOGICAL_SOURCE} ; ${SUBJECT_MAP} ; rml:predicateObjectMap ex:PredicateObjectMap .
ex:PredicateObjectMap rml:predicate ex:a .`)).rejects
        .toThrow('Expected a predicate and an object on the RML predicate-object map http://example.org/PredicateObjectMap');
    });

    it('should reject a term type that its position does not allow', async() => {
      await expect(translate(`
ex:PersonMap ${LOGICAL_SOURCE} ; rml:subjectMap [ rml:reference "id" ; rml:termType rml:Unknown ] .`))
        .rejects.toThrow('The RML term type <http://w3id.org/rml/Unknown> is not supported for a subject');
      await expect(translate(`
ex:PersonMap ${LOGICAL_SOURCE} ; rml:subjectMap [ rml:reference "id" ; rml:termType rml:Literal ] .`))
        .rejects.toThrow('The RML term type <http://w3id.org/rml/Literal> is not supported for a subject');
      await expect(translate(`
ex:PersonMap ${LOGICAL_SOURCE} ; ${SUBJECT_MAP} ; rml:predicateObjectMap [
  rml:predicateMap [ rml:reference "id" ; rml:termType rml:BlankNode ] ; rml:object ex:a ] .`))
        .rejects.toThrow('The RML term type <http://w3id.org/rml/BlankNode> is not supported for a predicate');
    });

    it('should reject a constant that its position or declared term type does not allow', async() => {
      await expect(translate(`ex:PersonMap ${LOGICAL_SOURCE} ; rml:subject "literal" .`))
        .rejects.toThrow(`The constant Literal 'literal' is not allowed as RML subject`);
      await expect(translate(`
ex:PersonMap ${LOGICAL_SOURCE} ; rml:subjectMap [ rml:constant "School" ; rml:termType rml:BlankNode ] .`))
        .rejects.toThrow(`The constant Literal 'School' is not allowed as RML <http://w3id.org/rml/BlankNode> subject`);
    });

    it('should reject a datatype or language on a constant term map', async() => {
      await expect(translate(`
ex:PersonMap ${LOGICAL_SOURCE} ; ${SUBJECT_MAP} ; rml:predicateObjectMap [
  rml:predicate ex:age ; rml:objectMap ex:AgeMap ] .
ex:AgeMap rml:constant "5" ; rml:datatype xsd:integer .`)).rejects.toThrow(
        'The RML property <http://w3id.org/rml/datatype> is not supported on the constant term map ' +
        'http://example.org/AgeMap',
      );
      await expect(translate(`
ex:PersonMap ${LOGICAL_SOURCE} ; rml:subjectMap ex:SubjectMap .
ex:SubjectMap rml:constant ex:a ; rml:language "en" .`)).rejects.toThrow(
        'The RML property <http://w3id.org/rml/language> is not supported on the constant term map ' +
        'http://example.org/SubjectMap',
      );
    });

    it('should reject more than one datatype or language on a term map', async() => {
      await expect(translate(`
ex:PersonMap ${LOGICAL_SOURCE} ; ${SUBJECT_MAP} ; rml:predicateObjectMap [
  rml:predicate ex:name ; rml:objectMap ex:NameMap ] .
ex:NameMap rml:reference "name" ; rml:datatype xsd:string ; rml:language "en" .`))
        .rejects.toThrow('Expected at most one datatype or language on the RML term map http://example.org/NameMap');
      await expect(translate(`
ex:PersonMap ${LOGICAL_SOURCE} ; ${SUBJECT_MAP} ; rml:predicateObjectMap [
  rml:predicate ex:age ; rml:objectMap ex:AgeMap ] .
ex:AgeMap rml:reference "age" ; rml:datatype xsd:integer, xsd:decimal .`))
        .rejects.toThrow('Expected at most one datatype or language on the RML term map http://example.org/AgeMap');
    });

    it('should reject a language tag that is not well-formed', async() => {
      await expect(translate(`
ex:PersonMap ${LOGICAL_SOURCE} ; ${SUBJECT_MAP} ; rml:predicateObjectMap [
  rml:predicate ex:name ; rml:objectMap [ rml:reference "name" ; rml:language "a-english" ] ] .`))
        .rejects.toThrow(`The RML language tag 'a-english' is not well-formed`);
    });
  });
});
