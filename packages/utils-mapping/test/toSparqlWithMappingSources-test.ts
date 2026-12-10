import { DataFactory } from 'rdf-data-factory';
import { MappingAlgebraFactory } from '../lib';
import { toSparqlWithMappingSources } from './toSparqlWithMappingSources';

const DF = new DataFactory();
const AF = new MappingAlgebraFactory(DF);

describe('toSparqlWithMappingSources', () => {
  const [ a0, a1, record, type, graph ] = [ 'a0', 'a1', 'record', 'type', 'graph' ].map(name => DF.variable(name));
  const people = AF.createMappingSource(
    { sourceUrl: 'people.csv', referenceFormulation: 'http://w3id.org/rml/CSV' },
    [{ variable: a0, reference: 'id' }, { variable: a1, reference: 'city' }],
  );

  it('should write a SOURCE operation as a pattern, and IRIs with the prefixes rml and xsd', () => {
    const typed = AF.createExtend(people, type, AF.createTermExpression(DF.namedNode('http://www.w3.org/2001/XMLSchema#int')));
    expect(toSparqlWithMappingSources(AF.createProject(typed, [ a0, type ]))).toBe(`SELECT ?a0 ( xsd:int AS ?type ) WHERE {
  SOURCE[rml:CSV - people.csv][?a0 -> id; ?a1 -> city]
}`);
  });

  it('should write the iterator and record variable of a SOURCE operation', () => {
    const source = AF.createMappingSource(
      { sourceUrl: 'people.json', referenceFormulation: 'http://example.org/JSON', iterator: '$.people[*]' },
      [{ variable: a0, reference: 'name' }],
      record,
    );
    expect(toSparqlWithMappingSources(AF.createProject(source, [ a0 ]))).toBe(`SELECT ?a0 WHERE {
  SOURCE[<http://example.org/JSON> - people.json - $.people[*]][?a0 -> name][record ?record]
}`);
  });

  it('should write the quads of a construct template in their graph', () => {
    const construct = AF.createConstruct(people, [
      AF.createPattern(a0, DF.namedNode('http://example.org/city'), a1),
      AF.createPattern(a0, DF.namedNode('http://example.org/city'), a1, graph),
    ]);
    expect(toSparqlWithMappingSources(construct)).toBe(`CONSTRUCT {
  ?a0 <http://example.org/city> ?a1 .
  GRAPH ?graph {
    ?a0 <http://example.org/city> ?a1 .
  }
}
WHERE {
  SOURCE[rml:CSV - people.csv][?a0 -> id; ?a1 -> city]
}`);
  });
});
