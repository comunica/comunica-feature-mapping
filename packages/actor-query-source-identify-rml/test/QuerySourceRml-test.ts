import { KeysQueryOperation } from '@comunica/context-entries';
import { ActionContext } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { isQuerySourceView } from '@comunica/utils-mapping';
import { DataFactory } from 'rdf-data-factory';
import { QuerySourceRml } from '../lib/QuerySourceRml';
import { unfoldPattern } from '../lib/unfold/unfoldPattern';
import { createViewDefinitions } from '../lib/unfold/ViewDefinition';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);

describe('QuerySourceRml', () => {
  const [ name, graph, data ] = [ 'name', 'graph', 'data' ]
    .map(localName => DF.namedNode(`http://example.org/${localName}`));
  const [ varX, varY, varS ] = [ 'x', 'y', 's' ].map(variableName => DF.variable(variableName));
  const construct = AF.createConstruct(
    AF.createPattern(varX, data, varY),
    [ AF.createPattern(varX, name, varY, graph) ],
  );
  const viewDefinitions = createViewDefinitions([ construct ], DF);
  const pattern = AF.createPattern(varS, name, DF.literal('Alice'), graph);
  const defaultGraphPattern = AF.createPattern(varS, name, DF.literal('Alice'));

  let source: QuerySourceRml;
  let context: IActionContext;

  beforeEach(() => {
    source = new QuerySourceRml('mapping.ttl', [ construct ], DF);
    context = new ActionContext();
  });

  it('should describe itself', async() => {
    expect(source.referenceValue).toBe('mapping.ttl');
    expect(source.toString()).toBe('QuerySourceRml(mapping.ttl)');
    expect(isQuerySourceView(source)).toBe(true);
    await expect(source.getFilterFactor()).resolves.toBe(1);
    expect(source.canContainBlankNodes()).toBe(false);
  });

  it('should only accept quad patterns', async() => {
    const variables = [ 's', 'p', 'o', 'g' ].map(variableName => DF.variable(variableName));
    await expect(source.getSelectorShape()).resolves.toEqual({
      type: 'operation',
      operation: {
        operationType: 'pattern',
        pattern: AF.createPattern(variables[0], variables[1], variables[2], variables[3]),
      },
      variablesOptional: variables,
    });
  });

  it('should unfold a pattern over its view definitions', () => {
    expect(source.unfoldPattern(pattern, context)).toEqual(unfoldPattern(pattern, viewDefinitions, DF));
    // The named graph of the view definition is only part of the default graph if that is the union of all graphs
    expect(source.unfoldPattern(defaultGraphPattern, context)).toEqual(AF.createUnion([]));
    expect(source.unfoldPattern(defaultGraphPattern, context.set(KeysQueryOperation.unionDefaultGraph, true)))
      .toEqual(unfoldPattern(defaultGraphPattern, viewDefinitions, DF, { unionDefaultGraph: true }));
  });

  it('should not evaluate patterns itself', () => {
    expect(() => source.queryBindings()).toThrow('QuerySourceRml(mapping.ttl) is a view: its quad patterns must be ' +
      'unfolded, by the actors that optimize and evaluate the patterns of views');
  });
});
