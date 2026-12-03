import type { IActionQueryOperation, MediatorQueryOperation } from '@comunica/bus-query-operation';
import { KeysQueryOperation } from '@comunica/context-entries';
import { ActionContext } from '@comunica/core';
import type { Bindings, IActionContext, IQueryOperationResult, MetadataBindings } from '@comunica/types';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import { isQuerySourceView } from '@comunica/utils-mapping';
import { getMetadataBindings, MetadataValidationState } from '@comunica/utils-metadata';
import { ArrayIterator } from 'asynciterator';
import { DataFactory } from 'rdf-data-factory';
import { QuerySourceRml } from '../lib/QuerySourceRml';
import { unfoldPattern } from '../lib/unfold/unfoldPattern';
import { createViewDefinitions } from '../lib/unfold/ViewDefinition';
import '@comunica/utils-jest';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
const BF = new BindingsFactory(DF);

describe('QuerySourceRml', () => {
  const name = DF.namedNode('http://example.org/name');
  const graph = DF.namedNode('http://example.org/graph');
  const construct = AF.createConstruct(
    AF.createPattern(DF.variable('x'), DF.namedNode('http://example.org/data'), DF.variable('y')),
    [ AF.createPattern(DF.variable('x'), name, DF.variable('y'), graph) ],
  );
  const viewDefinitions = createViewDefinitions([ construct ], DF);
  const pattern = AF.createPattern(DF.variable('s'), name, DF.literal('Alice'), graph);
  const defaultGraphPattern = AF.createPattern(DF.variable('s'), name, DF.literal('Alice'));
  const solution = BF.bindings([[ DF.variable('s'), DF.namedNode('ex:alice') ]]);
  const metadata: MetadataBindings = {
    state: new MetadataValidationState(),
    cardinality: { type: 'exact', value: 1 },
    variables: [{ variable: DF.variable('s'), canBeUndef: false }],
  };

  let source: QuerySourceRml;
  let context: IActionContext;
  let mediateQueryOperation: jest.Mock<Promise<IQueryOperationResult>, [IActionQueryOperation]>;
  let mediatorQueryOperation: MediatorQueryOperation;

  beforeEach(() => {
    mediateQueryOperation = jest.fn<Promise<IQueryOperationResult>, [IActionQueryOperation]>(async() => ({
      type: 'bindings',
      bindingsStream: new ArrayIterator<Bindings>([ solution ], { autoStart: false }),
      metadata: async() => metadata,
    }));
    const mediator: Pick<MediatorQueryOperation, 'mediate'> = { mediate: mediateQueryOperation };
    mediatorQueryOperation = <MediatorQueryOperation> mediator;
    source = new QuerySourceRml('mapping.ttl', [ construct ], false, DF, mediatorQueryOperation);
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

    const bag = new QuerySourceRml('mapping.ttl', [ construct ], true, DF, mediatorQueryOperation);
    expect(bag.unfoldPattern(pattern, context))
      .toEqual(unfoldPattern(pattern, viewDefinitions, DF, { asVirtualBag: true }));
  });

  it('should evaluate the unfolded operation of a pattern', async() => {
    const bindingsStream = source.queryBindings(pattern, context);
    await expect(getMetadataBindings(bindingsStream)()).resolves.toBe(metadata);
    await expect(bindingsStream).toEqualBindingsStream([ solution ]);
    expect(mediateQueryOperation)
      .toHaveBeenCalledWith({ operation: unfoldPattern(pattern, viewDefinitions, DF), context });
  });

  it('should reject other operations than quad patterns', () => {
    expect(() => source.queryBindings(AF.createNop(), context))
      .toThrow('QuerySourceRml(mapping.ttl) only supports quad patterns, as its selector shape says');
  });

  it('should fail the bindings after their metadata if the unfolded operation can not be evaluated', async() => {
    mediateQueryOperation.mockRejectedValue(new Error('no actor evaluates the operation'));
    const bindingsStream = source.queryBindings(pattern, context);
    await expect(getMetadataBindings(bindingsStream)()).resolves
      .toMatchObject({ variables: [{ variable: DF.variable('s'), canBeUndef: true }]});
    await expect(bindingsStream.toArray()).rejects.toThrow('no actor evaluates the operation');
  });
});
