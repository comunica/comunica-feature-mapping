import { DataFactory } from 'rdf-data-factory';
import { MappingAlgebraFactory, toSparqlWithMappingSources } from '../lib';

const DF = new DataFactory();
const AF = new MappingAlgebraFactory(DF);

describe('toSparqlWithMappingSources', () => {
  const [ a0, a1, record, type, graph ] = [ 'a0', 'a1', 'record', 'type', 'graph' ].map(name => DF.variable(name));
  const people = AF.createMappingSource(
    { sourceUrl: 'people.csv', referenceFormulation: 'http://w3id.org/rml/CSV' },
    [{ variable: a0, reference: 'id' }, { variable: a1, reference: 'city' }],
  );

  it('should write a SOURCE operation as a pattern, and IRIs with a local name with prefix rml or xsd', () => {
    const typed = AF.createExtend(people, type, AF.createTermExpression(DF.namedNode('http://www.w3.org/2001/XMLSchema#int')));
    const other = AF.createExtend(typed, graph, AF.createTermExpression(DF.namedNode('http://w3id.org/rml/a/b')));
    expect(toSparqlWithMappingSources(AF.createProject(other, [ a0, type, graph ])))
      .toBe(`SELECT ?a0 ( xsd:int AS ?type ) ( <http://w3id.org/rml/a/b> AS ?graph ) WHERE {
  SOURCE rml:CSV "people.csv" {
    ?a0 "id" .
    ?a1 "city" .
  }
}`);
  });

  it('should write the iterator and record variable of a SOURCE operation, and escape its strings', () => {
    const source = AF.createMappingSource(
      { sourceUrl: 'people.json', referenceFormulation: 'http://example.org/JSON', iterator: '$.people[*]' },
      [{ variable: a0, reference: `$['a "b"']` }],
      record,
    );
    expect(toSparqlWithMappingSources(AF.createProject(source, [ a0 ]))).toBe(`SELECT ?a0 WHERE {
  SOURCE <http://example.org/JSON> "people.json" ITERATOR "$.people[*]" {
    ?a0 "$['a \\"b\\"']" .
    RECORD ?record .
  }
}`);
  });

  it('should write the groups of references of a SOURCE operation', () => {
    const source = { ...people, references: [], referenceGroups: [ people.references, []]};
    expect(toSparqlWithMappingSources(AF.createProject(source, [ a0 ]))).toBe(`SELECT ?a0 WHERE {
  SOURCE rml:CSV "people.csv" {
    GROUP {
      ?a0 "id" .
      ?a1 "city" .
    }
    GROUP {
    }
  }
}`);
  });

  it('should write the quads of a construct template in their graph, in order', () => {
    const city = DF.namedNode('http://example.org/city');
    const construct = AF.createConstruct(people, [
      AF.createPattern(a0, city, a1, DF.namedNode('graph')),
      AF.createPattern(a0, city, a1),
      AF.createPattern(a0, city, a1, graph),
    ]);
    expect(toSparqlWithMappingSources(construct)).toBe(`CONSTRUCT {
  GRAPH <graph> {
    ?a0 <http://example.org/city> ?a1 .
  }
  ?a0 <http://example.org/city> ?a1 .
  GRAPH ?graph {
    ?a0 <http://example.org/city> ?a1 .
  }
}
WHERE {
  SOURCE rml:CSV "people.csv" {
    ?a0 "id" .
    ?a1 "city" .
  }
}`);
  });

  it('should write a union without operands as VALUES without variables and rows', () => {
    expect(toSparqlWithMappingSources(AF.createConstruct(AF.createUnion([]), [ AF.createPattern(a0, a1, record) ])))
      .toBe(`CONSTRUCT {
  ?a0 ?a1 ?record .
}
WHERE {
  VALUES( ){
  }
}`);
  });
});
