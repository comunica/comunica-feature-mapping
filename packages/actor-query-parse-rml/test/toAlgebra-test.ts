import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { FUNCTION_RML_TO_IRI, RmlAlgebraFactory } from '@comunica/utils-rml';
import { IndirBuilder } from '@traqula/core';
import { Parser } from 'n3';
import { DataFactory } from 'rdf-data-factory';
import { RmlMappingGraph } from '../lib/RmlMappingGraph';
import { RmlVocabulary } from '../lib/RmlVocabulary';
import type { RmlReadIndir } from '../lib/toAlgebra';
import {
  createRmlAlgebraContext,
  readBaseIri,
  readConstantTermMap,
  readExpressionMap,
  RmlLogicalSourceReferences,
  rmlReadBuilder,
  rmlToAlgebraBuilder,
  rmlTranslateBuilder,
  translateTermMap,
} from '../lib/toAlgebra';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);

const MAPPING = new Parser({ factory: DF }).parse(`
@prefix rml: <http://w3id.org/rml/> .
<http://example.org/PersonMap> rml:logicalSource [ rml:source "people.csv" ] ;
  rml:subjectMap [ rml:template "person/{id}" ] ;
  rml:predicateObjectMap [ rml:predicate <http://example.org/a> ; rml:object "b" ] .`);

/**
 * Get the expression that the construct of a single triples map binds to its subjects.
 * @param operation The translation of a mapping with a single triples map and subject map.
 * @return The expression generating the subjects.
 */
function getSubjectExpression(operation: Algebra.Distinct): Algebra.Expression {
  const [ construct ] = <Algebra.Construct[]> (<Algebra.Union> operation.input).input;
  return (<Algebra.Extend> construct.input).expression;
}

describe('rmlToAlgebraBuilder', () => {
  const context = createRmlAlgebraContext({
    mappingQuads: MAPPING,
    dataFactory: DF,
    algebraFactory: AF,
    baseIRI: 'http://base.org/',
  });

  it('should translate a mapping with the base IRI of the context', () => {
    const translator = rmlToAlgebraBuilder.build();
    const operation = translator.translateMapping(context, translator.readMapping(context));
    expect(getSubjectExpression(operation)).toEqual(AF.createNamedExpression(DF.namedNode(FUNCTION_RML_TO_IRI), [
      AF.createTermExpression(DF.literal('http://base.org/')),
      AF.createTermExpression(DF.literal('iri')),
      AF.createTermExpression(DF.literal('person/')),
      AF.createTermExpression(DF.variable('reference0')),
    ]));
  });

  it('should call a replaced rule from the rules that use it', () => {
    const fixedBaseIri: RmlReadIndir<'readBaseIri', string, [unknown]> = {
      name: readBaseIri.name,
      fun: () => () => 'http://other.org/',
    };
    const translator = IndirBuilder.create(rmlToAlgebraBuilder).patchRule(fixedBaseIri).build();
    const operation = translator.translateMapping(context, translator.readMapping(context));
    expect((<Algebra.NamedExpression> getSubjectExpression(operation)).args[0])
      .toEqual(AF.createTermExpression(DF.literal('http://other.org/')));
  });

  it('should read and translate with separate builders and contexts', () => {
    const triplesMaps = rmlReadBuilder.build()
      .readMapping({ dataFactory: DF, mapping: new RmlMappingGraph(MAPPING), baseIRI: 'http://base.org/' });
    const translateContext = { dataFactory: DF, algebraFactory: AF, rmlAlgebraFactory: new RmlAlgebraFactory() };
    const operation = rmlTranslateBuilder.build().translateMapping(translateContext, triplesMaps);

    const translator = rmlToAlgebraBuilder.build();
    expect(operation).toEqual(translator.translateMapping(context, translator.readMapping(context)));
  });

  it('should keep the natural datatype of a referenced literal', () => {
    const references = new RmlLogicalSourceReferences(DF, 'reference');
    const expression = rmlToAlgebraBuilder.build()[translateTermMap.name](
      context,
      { reference: 'age', termType: RmlVocabulary.Literal, baseIRI: '' },
      references,
    );
    expect(expression).toEqual(AF.createTermExpression(DF.variable('reference0')));
  });

  describe('with a triple term as constant', () => {
    const tripleTerm = DF.quad(DF.namedNode('ex:a'), DF.namedNode('ex:b'), DF.namedNode('ex:c'));
    const expressionMap = DF.namedNode('http://example.org/ExpressionMap');
    const tripleTermContext = createRmlAlgebraContext({
      mappingQuads: [ DF.quad(expressionMap, DF.namedNode(RmlVocabulary.constant), tripleTerm) ],
      dataFactory: DF,
      algebraFactory: AF,
    });

    it('should reject it in an expression map', () => {
      expect(() => rmlToAlgebraBuilder.build()[readExpressionMap.name](tripleTermContext, expressionMap)).toThrow(
        `The constant Quad '' is not supported on the RML map http://example.org/ExpressionMap`,
      );
    });

    it('should reject it as a constant term map', () => {
      expect(() => rmlToAlgebraBuilder.build()[readConstantTermMap.name](tripleTermContext, tripleTerm, 'object'))
        .toThrow(`The constant Quad '' is not allowed as RML object`);
    });
  });
});
