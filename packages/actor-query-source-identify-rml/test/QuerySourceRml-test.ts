import { ActionContext } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import { isQuerySourceView } from '@comunica/utils-mapping';
import { getMetadataBindings, MetadataValidationState } from '@comunica/utils-metadata';
import { ArrayIterator } from 'asynciterator';
import { DataFactory } from 'rdf-data-factory';
import { QuerySourceRml } from '../lib/QuerySourceRml';
import '@comunica/utils-jest';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
const BF = new BindingsFactory(DF);

describe('QuerySourceRml', () => {
  const name = DF.namedNode('http://example.org/name');
  const viewDefinition = AF.createConstruct(
    AF.createPattern(DF.variable('x'), DF.namedNode('http://example.org/data'), DF.variable('view0')),
    [ AF.createPattern(DF.variable('x'), name, DF.variable('view0')) ],
  );
  const pattern = AF.createPattern(DF.variable('s'), name, DF.literal('Alice'));
  // The variable of the view definition is named apart from the variables of the pattern, which has no view0
  const unfoldedPattern = AF.createDistinct(AF.createProject(AF.createFilter(
    AF.createPattern(DF.variable('s'), DF.namedNode('http://example.org/data'), DF.variable('view0')),
    AF.createOperatorExpression('&&', [
      AF.createOperatorExpression('&&', [
        AF.createOperatorExpression('bound', [ AF.createTermExpression(DF.variable('s')) ]),
        AF.createOperatorExpression('bound', [ AF.createTermExpression(DF.variable('view0')) ]),
      ]),
      AF.createOperatorExpression(
        'sameterm',
        [ AF.createTermExpression(DF.literal('Alice')), AF.createTermExpression(DF.variable('view0')) ],
      ),
    ]),
  ), [ DF.variable('s') ]));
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
    source = new QuerySourceRml('mapping.ttl', [ viewDefinition ], DF, mediatorQueryOperation);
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
    const otherPattern = AF.createPattern(DF.variable('s'), DF.namedNode('ex:other'), DF.variable('o'));
    expect(source.unfoldPattern(otherPattern, jest.fn())).toEqual(AF.createUnion([]));
    expect(source.unfoldPattern(AF.createPattern(DF.variable('s'), name, DF.variable('o')), jest.fn()))
      .toEqual(AF.createDistinct(AF.createProject(AF.createFilter(
        AF.createPattern(DF.variable('s'), DF.namedNode('http://example.org/data'), DF.variable('o')),
        AF.createOperatorExpression('&&', [
          AF.createOperatorExpression('bound', [ AF.createTermExpression(DF.variable('s')) ]),
          AF.createOperatorExpression('bound', [ AF.createTermExpression(DF.variable('o')) ]),
        ]),
      ), [ DF.variable('s'), DF.variable('o') ])));
  });

  it('should evaluate the unfolded operation of a pattern', async() => {
    const bindingsStream = source.queryBindings(pattern, context);
    await expect(getMetadataBindings(bindingsStream)()).resolves.toBe(metadata);
    await expect(bindingsStream).toEqualBindingsStream([ solution ]);
    expect(mediatorQueryOperation.mediate).toHaveBeenCalledWith({ operation: unfoldedPattern, context });
  });

  it('should fail the bindings after their metadata if the unfolded operation can not be evaluated', async() => {
    mediatorQueryOperation.mediate.mockRejectedValue(new Error('no actor evaluates the operation'));
    const bindingsStream = source.queryBindings(pattern, context);
    await expect(getMetadataBindings(bindingsStream)()).resolves
      .toMatchObject({ cardinality: { type: 'estimate', value: Number.POSITIVE_INFINITY }, variables: []});
    await expect(bindingsStream.toArray()).rejects.toThrow('no actor evaluates the operation');
  });
});
