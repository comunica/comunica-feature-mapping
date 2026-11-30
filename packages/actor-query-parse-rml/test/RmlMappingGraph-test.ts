import { DataFactory } from 'rdf-data-factory';
import { RmlMappingGraph } from '../lib/RmlMappingGraph';

const DF = new DataFactory();

describe('RmlMappingGraph', () => {
  const mapping = new RmlMappingGraph([
    DF.quad(DF.namedNode('ex:s'), DF.namedNode('ex:p'), DF.literal('a')),
    DF.quad(DF.namedNode('ex:s'), DF.namedNode('ex:p'), DF.literal('b')),
  ], DF);

  it('should throw on multiple values for an optional object', () => {
    expect(() => mapping.getOptionalObject(DF.namedNode('ex:s'), 'ex:p'))
      .toThrow('Expected at most one <ex:p> on ex:s in the RML mapping');
  });

  it('should throw on a missing required object', () => {
    expect(() => mapping.getRequiredObject(DF.namedNode('ex:s'), 'ex:unknown'))
      .toThrow('Expected a <ex:unknown> on ex:s in the RML mapping');
  });
});
