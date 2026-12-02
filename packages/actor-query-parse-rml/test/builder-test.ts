import { IndirBuilder } from '@traqula/core';
import { Parser } from 'n3';
import { DataFactory } from 'rdf-data-factory';
import type { RmlReadIndir } from '../lib/readRdf';
import { readBaseIri } from '../lib/readRdf';
import { RmlAlgebraFactory } from '../lib/rmlAlgebra';
import { createRmlAlgebraContext, rmlToAlgebraBuilder } from '../lib/toRmlAlgebra';

const DF = new DataFactory();
const MAPPING = new Parser().parse(`
@prefix rml: <http://w3id.org/rml/> .
<http://example.org/PersonMap> rml:logicalSource [ rml:source "people.csv" ] ;
  rml:subjectMap [ rml:template "person/{id}" ] ;
  rml:predicateObjectMap [ rml:predicate <http://example.org/a> ; rml:object <http://example.org/b> ] .`);

describe('rmlToAlgebraBuilder', () => {
  it('should call a patched rule from the rules that use it', () => {
    const fixedBaseIri: RmlReadIndir<'readBaseIri', string, [unknown]> = {
      name: readBaseIri.name,
      fun: () => () => 'http://patched.org/',
    };
    const context = createRmlAlgebraContext({
      mappingQuads: MAPPING,
      dataFactory: DF,
      baseIRI: 'http://base.org/',
    });
    const translate = (builder: typeof rmlToAlgebraBuilder): string =>
      JSON.stringify(builder.build().readAndTranslateMapping(context));
    expect(translate(rmlToAlgebraBuilder)).toContain('http://base.org/');
    const patched = translate(IndirBuilder.create(rmlToAlgebraBuilder).patchRule(fixedBaseIri));
    expect(patched).toContain('http://patched.org/');
    expect(patched).not.toContain('http://base.org/');
  });
});

describe('createRmlAlgebraContext', () => {
  it('should use the given algebra factory', () => {
    const algebraFactory = new RmlAlgebraFactory();
    expect(createRmlAlgebraContext({ mappingQuads: MAPPING, dataFactory: DF, algebraFactory }).algebraFactory)
      .toBe(algebraFactory);
  });

  it('should create an algebra factory if none is given, also if it is undefined', () => {
    expect(createRmlAlgebraContext({ mappingQuads: MAPPING, dataFactory: DF, algebraFactory: undefined })
      .algebraFactory).toBeInstanceOf(RmlAlgebraFactory);
  });
});
