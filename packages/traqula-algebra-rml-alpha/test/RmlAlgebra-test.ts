import { join } from 'node:path';
import type * as RDF from '@rdfjs/types';
import { AlgebraFactory } from '@traqula/algebra-transformations-1-2';
import { DataFactory } from 'rdf-data-factory';
import type { IRmlLoweringContext } from '../lib';
import {
  createConjunctiveFilter,
  createRmlAlgebraContext,
  getRmlSchema,
  lowerRmlDataset,
  lowerRmlOperation,
  MappingAlgebraFactory,
  RmlAlgebra,
  RmlAlgebraFactory,
  rmlToAlgebraBuilder,
  TypesMapping,
} from '../lib';
import {
  expectStaticError,
  expectStaticJson,
  expectStaticSparql,
  listStatics,
  parseMapping,
  parseStaticMapping,
  readStaticOperation,
  STATICS_BASE_IRI,
  STATICS_DIRECTORY,
  STATICS_MAPPING_DIRECTORY,
  STATICS_MAPPING_EXTENSIONS,
  withExpectedResult,
} from './staticsUtil';

const DF = new DataFactory();

/**
 * The context to lower the RML algebra with.
 */
const lowerContext: IRmlLoweringContext = { dataFactory: DF, algebraFactory: new MappingAlgebraFactory(DF) };

/**
 * Translate the quads of a mapping into the RML algebra.
 * @param mappingQuads The quads of the mapping.
 * @param options The base IRI and mapping directory, if any.
 * @param options.baseIRI The base IRI of the mapping.
 * @param options.mappingDirectory The IRI of the directory of the mapping.
 * @return The RML algebra of the mapping.
 */
function translateToRmlAlgebra(
  mappingQuads: RDF.Quad[],
  options: { baseIRI?: string; mappingDirectory?: string } = {},
): RmlAlgebra.Operation {
  return rmlToAlgebraBuilder.build()
    .readAndTranslateMapping(createRmlAlgebraContext({ mappingQuads, dataFactory: DF, ...options }));
}

describe('the translation of an RML mapping', () => {
  const mapping = `
@prefix rml: <http://w3id.org/rml/> .
<http://example.org/PersonMap>
  rml:logicalSource [ rml:source [ rml:root rml:MappingDirectory ; rml:path "people.csv" ] ] ;
  rml:subject <http://example.org/person> ;
  rml:predicateObjectMap [ rml:predicate <http://example.org/a> ; rml:object <http://example.org/b> ] .`;

  /**
   * Translate the mapping into the RML algebra, and get the URL of the source it reads.
   * @param mappingDirectory The IRI of the directory of the mapping, if any.
   * @return The source URL of the source operator.
   */
  function translateSourceUrl(mappingDirectory?: string): string {
    let operation: RmlAlgebra.Operation = translateToRmlAlgebra(parseMapping(mapping), { mappingDirectory });
    while ('input' in operation) {
      operation = Array.isArray(operation.input) ? operation.input[0] : operation.input;
    }
    return (<RmlAlgebra.Source> operation).logicalSource.sourceUrl;
  }

  it('should keep source paths in the mapping directory without a mapping directory', () => {
    expect(translateSourceUrl()).toBe('people.csv');
  });

  it('should resolve source paths against a mapping directory with a trailing slash', () => {
    expect(translateSourceUrl('file:///mappings/')).toBe('file:///mappings/people.csv');
  });

  describe('on the static tests', () => {
    const options = { baseIRI: STATICS_BASE_IRI, mappingDirectory: STATICS_MAPPING_DIRECTORY };

    const validStatics = listStatics('valid', STATICS_MAPPING_EXTENSIONS);

    it.each(validStatics)('should translate %s', (_, path, expectedPath) => {
      expectStaticJson(translateToRmlAlgebra(parseStaticMapping(path), options), `${expectedPath}.rml.json`);
    });

    it.each(withExpectedResult(validStatics, '.lowered.sparql'))('should lower the translation of %s', (
      _,
      path,
      expectedPath,
    ) => {
      const rmlAlgebra = translateToRmlAlgebra(parseStaticMapping(path), options);
      expectStaticSparql(lowerRmlDataset(rmlAlgebra, lowerContext), `${expectedPath}.lowered.sparql`);
    });

    it.each(listStatics('invalid', STATICS_MAPPING_EXTENSIONS))('should reject %s', (_, path, expectedPath) => {
      let error: unknown;
      try {
        translateToRmlAlgebra(parseStaticMapping(path), options);
      } catch (thrown: unknown) {
        error = thrown;
      }
      expectStaticError(error, expectedPath);
    });
  });
});

describe('the lowering of the RML algebra', () => {
  it.each(listStatics('lowering', [ '.rml.json' ]))('should lower %s', (_, path, expectedPath) => {
    expectStaticSparql(lowerRmlDataset(readStaticOperation(path), lowerContext), `${expectedPath}.lowered.sparql`);
  });

  it('should lower a union into the constructs of its relations', () => {
    const relation = readStaticOperation(join(STATICS_DIRECTORY, 'lowering', 'nested-unions.rml.json'));
    const factory = new RmlAlgebraFactory();
    const constructs = lowerRmlDataset(relation, lowerContext);
    expect(lowerRmlDataset(factory.createUnion([ relation, relation ]), lowerContext))
      .toEqual([ ...constructs, ...constructs ]);
  });

  it('should leave out the projection onto the quad attributes that ends a relation', () => {
    const factory = new RmlAlgebraFactory();
    const term = DF.namedNode('http://example.org/a');
    const relation = factory.createRelation(
      [ ...RmlAlgebra.QUAD_ATTRIBUTE_LIST ],
      [ Object.fromEntries(RmlAlgebra.QUAD_ATTRIBUTE_LIST.map(attribute => [ attribute, term ])) ],
    );
    expect(lowerRmlDataset(factory.createProject(relation, [ ...RmlAlgebra.QUAD_ATTRIBUTE_LIST ]), lowerContext))
      .toEqual(lowerRmlDataset(relation, lowerContext));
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

  it('should lower a projection into a projection onto the variables of its attributes', () => {
    const factory = new RmlAlgebraFactory();
    const tuples = [{ a: DF.literal('1'), b: DF.literal('2') }];
    const { algebraFactory } = lowerContext;
    const projection = factory.createProject(factory.createRelation([ 'a', 'b' ], tuples), [ 'a' ]);
    expect(lowerRmlOperation(projection, lowerContext))
      .toEqual(algebraFactory.createProject(
        algebraFactory.createValues([ DF.variable('a'), DF.variable('b') ], tuples),
        [ DF.variable('a') ],
      ));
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

describe('MappingAlgebraFactory', () => {
  const algebraFactory = new MappingAlgebraFactory(DF);
  const logicalSource = { sourceUrl: 'data.csv', referenceFormulation: 'ex:CSV' };

  it('should create a mapping source that names its logical source', () => {
    const references = [{ variable: DF.variable('v'), reference: 'r' }];
    const iterator = '$.items[*]';
    expect(algebraFactory.createMappingSource({ ...logicalSource, iterator }, references, DF.variable('r'))).toEqual({
      type: TypesMapping.MAPPING_SOURCE,
      ...logicalSource,
      iterator,
      references,
      recordVariable: DF.variable('r'),
    });
  });

  it('should create a mapping source without an iterator or record variable', () => {
    const source = algebraFactory.createMappingSource(logicalSource, []);
    expect(source.iterator).toBeUndefined();
    expect(source.recordVariable).toBeUndefined();
    expect(source.references).toEqual([]);
  });
});

describe('createConjunctiveFilter', () => {
  it('should filter on the conjunction of conditions, and not filter without conditions', () => {
    const AF = new AlgebraFactory(DF);
    const input = AF.createNop();
    const [ first, second ] = [ 'a', 'b' ].map(name => AF.createTermExpression(DF.variable(name)));
    expect(createConjunctiveFilter(AF, input, [])).toBe(input);
    expect(createConjunctiveFilter(AF, input, [ first ])).toEqual(AF.createFilter(input, first));
    expect(createConjunctiveFilter(AF, input, [ first, second ]))
      .toEqual(AF.createFilter(input, AF.createOperatorExpression('&&', [ first, second ])));
  });
});
