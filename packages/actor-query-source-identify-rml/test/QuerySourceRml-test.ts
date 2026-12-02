import { KeysQueryOperation } from '@comunica/context-entries';
import { ActionContext } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import { isQuerySourceView } from '@comunica/utils-mapping';
import { getMetadataBindings, MetadataValidationState } from '@comunica/utils-metadata';
import type * as RDF from '@rdfjs/types';
import { ArrayIterator } from 'asynciterator';
import { DataFactory } from 'rdf-data-factory';
import { QuerySourceRml } from '../lib/QuerySourceRml';
import { unfoldPattern } from '../lib/unfoldPattern';
import '@comunica/utils-jest';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
const BF = new BindingsFactory(DF);

describe('QuerySourceRml', () => {
  const name = DF.namedNode('http://example.org/name');
  const graph = DF.namedNode('http://example.org/graph');
  const viewDefinition = AF.createConstruct(
    AF.createPattern(DF.variable('x'), DF.namedNode('http://example.org/data'), DF.variable('view0')),
    [ AF.createPattern(DF.variable('x'), name, DF.variable('view0'), graph) ],
  );
  const pattern = AF.createPattern(DF.variable('s'), name, DF.literal('Alice'), graph);
  const defaultGraphPattern = AF.createPattern(DF.variable('s'), name, DF.literal('Alice'));
  const solution = BF.bindings([[ DF.variable('s'), DF.namedNode('ex:alice') ]]);
  const metadata = {
    state: new MetadataValidationState(),
    cardinality: { type: 'exact', value: 1 },
    variables: [{ variable: DF.variable('s'), canBeUndef: false }],
  };

  let source: QuerySourceRml;
  let context: IActionContext;
  let mediatorQueryOperation: any;

  beforeEach(() => {
    mediatorQueryOperation = {
      mediate: jest.fn(async() => ({
        type: 'bindings',
        bindingsStream: new ArrayIterator([ solution ], { autoStart: false }),
        metadata: async() => metadata,
      })),
    };
    source = new QuerySourceRml('mapping.ttl', [ viewDefinition ], false, DF, mediatorQueryOperation);
    context = new ActionContext();
  });

  it('should describe itself', async() => {
    expect(source.referenceValue).toBe('mapping.ttl');
    expect(source.toString()).toBe('QuerySourceRml(mapping.ttl)');
    expect(isQuerySourceView(source)).toBe(true);
    await expect(source.getFilterFactor()).resolves.toBe(1);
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
    expect(() => source.queryQuads()).toThrow(`${source.toString()} does not support construct operations`);
    expect(() => source.queryBoolean()).toThrow(`${source.toString()} does not support ask operations`);
    expect(() => source.queryVoid()).toThrow(`${source.toString()} does not support update operations`);
  });

  it('should unfold a pattern over its view definitions', () => {
    const createVariable = (): RDF.Variable => DF.variable('fresh');
    expect(source.unfoldPattern(pattern, createVariable, context))
      .toEqual(unfoldPattern(pattern, [ viewDefinition ], createVariable, AF));
    // The named graph of the view definition is only part of the default graph if that is the union of all graphs
    expect(source.unfoldPattern(defaultGraphPattern, createVariable, context)).toEqual(AF.createUnion([]));
    expect(source.unfoldPattern(
      defaultGraphPattern,
      createVariable,
      context.set(KeysQueryOperation.unionDefaultGraph, true),
    )).toEqual(unfoldPattern(defaultGraphPattern, [ viewDefinition ], createVariable, AF, { unionDefaultGraph: true }));

    const bag = new QuerySourceRml('mapping.ttl', [ viewDefinition ], true, DF, mediatorQueryOperation);
    expect(bag.unfoldPattern(pattern, createVariable, context))
      .toEqual(unfoldPattern(pattern, [ viewDefinition ], createVariable, AF, { asVirtualBag: true }));
  });

  it('should evaluate the unfolded operation of a pattern', async() => {
    const bindingsStream = source.queryBindings(pattern, context);
    await expect(getMetadataBindings(bindingsStream)()).resolves.toBe(metadata);
    await expect(bindingsStream).toEqualBindingsStream([ solution ]);
    // The variable of the view definition is named apart from the variables of the pattern, which has no view0
    expect(mediatorQueryOperation.mediate).toHaveBeenCalledWith({
      operation: unfoldPattern(pattern, [ viewDefinition ], () => DF.variable('view0'), AF),
      context,
    });
  });

  it('should fail the bindings after their metadata if the unfolded operation can not be evaluated', async() => {
    mediatorQueryOperation.mediate.mockRejectedValue(new Error('no actor evaluates the operation'));
    const bindingsStream = source.queryBindings(pattern, context);
    await expect(getMetadataBindings(bindingsStream)()).resolves
      .toMatchObject({ variables: [{ variable: DF.variable('s'), canBeUndef: true }]});
    await expect(bindingsStream.toArray()).rejects.toThrow('no actor evaluates the operation');
  });
});
