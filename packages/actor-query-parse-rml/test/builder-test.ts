import { IndirBuilder } from '@traqula/core';
import { Parser } from 'n3';
import { DataFactory } from 'rdf-data-factory';
import { RmlMappingGraph } from '../lib/RmlMappingGraph';
import type { RmlReadContext, RmlReadIndir } from '../lib/toAlgebra';
import { readBaseIri, rmlReadBuilder } from '../lib/toAlgebra';

const DF = new DataFactory();
const MAPPING = new Parser().parse(`
@prefix rml: <http://w3id.org/rml/> .
<http://example.org/PersonMap> rml:logicalSource [ rml:source "people.csv" ] ;
  rml:subjectMap [ rml:template "person/{id}" ] ;
  rml:predicateObjectMap [ rml:predicate <http://example.org/a> ; rml:object <http://example.org/b> ] .`);

describe('rmlReadBuilder', () => {
  it('should call a patched rule from the rules that use it', () => {
    const fixedBaseIri: RmlReadIndir<'readBaseIri', string, [unknown]> = {
      name: readBaseIri.name,
      fun: () => () => 'http://patched.org/',
    };
    const context: RmlReadContext =
      { mapping: new RmlMappingGraph(MAPPING, DF), dataFactory: DF, baseIRI: 'http://base.org/' };
    const read = (builder: typeof rmlReadBuilder): string => JSON.stringify(builder.build().readMapping(context));
    expect(read(rmlReadBuilder)).toContain('http://base.org/');
    const patched = read(IndirBuilder.create(rmlReadBuilder).patchRule(fixedBaseIri));
    expect(patched).toContain('http://patched.org/');
    expect(patched).not.toContain('http://base.org/');
  });
});
