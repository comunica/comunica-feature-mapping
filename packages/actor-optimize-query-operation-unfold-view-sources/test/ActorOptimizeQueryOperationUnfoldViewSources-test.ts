import {
  QuerySourceSkolemized,
} from '@comunica/actor-optimize-query-operation-query-source-skolemize';
import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import type {
  IActionQuerySourceIdentify,
  IActorQuerySourceIdentifyOutput,
  MediatorQuerySourceIdentify,
} from '@comunica/bus-query-source-identify';
import { KeysQueryOperation } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext, IQuerySource } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import type { IQuerySourceLogicalSourceView, IQuerySourceView, MappingSource } from '@comunica/utils-mapping';
import { getUnidentifiedLogicalSource, MappingAlgebraFactory, RmlAlgebra } from '@comunica/utils-mapping';
import { assignOperationSource, getOperationSource } from '@comunica/utils-query-operation';
import type * as RDF from '@rdfjs/types';
import { DataFactory } from 'rdf-data-factory';
import {
  ActorOptimizeQueryOperationUnfoldViewSources,
} from '../lib/ActorOptimizeQueryOperationUnfoldViewSources';
import '@comunica/utils-jest';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
const RAF = new MappingAlgebraFactory();

/**
 * Create a SOURCE operation of a logical source.
 * @param sourceUrl The URL of the source.
 * @param variable The variable of its single reference.
 * @return The operation.
 */
function createMappingSource(sourceUrl: string, variable: string): MappingSource {
  return RAF.createMappingSource(
    { sourceType: RmlAlgebra.SourceTypes.DOCUMENT, sourceUrl, referenceFormulation: 'ex:formulation' },
    [{ variable: DF.variable(variable), reference: 'r' }],
  );
}

describe('ActorOptimizeQueryOperationUnfoldViewSources', () => {
  let actor: ActorOptimizeQueryOperationUnfoldViewSources;
  let context: IActionContext;
  let unfoldPattern: jest.Mock<Algebra.Operation, [Algebra.Pattern, IActionContext]>;
  let viewSource: IQuerySourceView;
  let otherSource: IQuerySource;
  let unfoldMappingSource: jest.Mock<Promise<Algebra.Operation>, [MappingSource, IActionContext]>;
  let mediateQuerySourceIdentify: jest.Mock<Promise<IActorQuerySourceIdentifyOutput>, [IActionQuerySourceIdentify]>;

  beforeEach(() => {
    // The logical source view.csv is a view, which unfolds into no values of the variable of its reference
    unfoldMappingSource = jest.fn<Promise<Algebra.Operation>, [MappingSource, IActionContext]>(
      async mappingSource => AF.createValues([ mappingSource.references[0].variable ], []),
    );
    const logicalView: Pick<IQuerySourceLogicalSourceView, 'unfoldMappingSource'> = { unfoldMappingSource };
    mediateQuerySourceIdentify = jest.fn<Promise<IActorQuerySourceIdentifyOutput>, [IActionQuerySourceIdentify]>(
      async({ querySourceUnidentified }) => ({ querySource: {
        source: querySourceUnidentified.value === 'view.csv' ?
          <IQuerySourceLogicalSourceView> logicalView :
          otherSource,
      }}),
    );
    const mediatorQuerySourceIdentify: Pick<MediatorQuerySourceIdentify, 'mediate'> =
      { mediate: mediateQuerySourceIdentify };
    actor = new ActorOptimizeQueryOperationUnfoldViewSources({
      name: 'actor',
      bus: new Bus({ name: 'bus' }),
      mediatorQuerySourceIdentify: <MediatorQuerySourceIdentify> mediatorQuerySourceIdentify,
    });
    // The view unfolds a pattern into no values for its subject
    unfoldPattern = jest.fn<Algebra.Operation, [Algebra.Pattern, IActionContext]>(
      pattern => AF.createValues([ <RDF.Variable> pattern.subject ], []),
    );
    const view: Pick<IQuerySourceView, 'unfoldPattern'> = { unfoldPattern };
    viewSource = <IQuerySourceView> view;
    const other: Pick<IQuerySource, 'referenceValue'> = { referenceValue: 'other' };
    otherSource = <IQuerySource> other;
    context = new ActionContext({ [KeysQueryOperation.querySources.name]: [{ source: viewSource }]});
  });

  it('should be an ActorOptimizeQueryOperation', () => {
    expect(actor).toBeInstanceOf(ActorOptimizeQueryOperation);
  });

  it('should always test', async() => {
    await expect(actor.test({ operation: AF.createNop(), context })).resolves.toPassTestVoid();
  });

  it('should unfold the patterns that are assigned to a view', async() => {
    const viewPattern = assignOperationSource(
      AF.createPattern(DF.variable('a'), DF.namedNode('ex:p'), DF.variable('o')),
      { source: viewSource },
    );
    const skolemizedViewPattern = assignOperationSource(
      AF.createPattern(DF.variable('b'), DF.namedNode('ex:q'), DF.variable('o')),
      { source: new QuerySourceSkolemized(viewSource, '0') },
    );
    const otherPattern = assignOperationSource(
      AF.createPattern(DF.variable('s'), DF.namedNode('ex:r'), DF.variable('o')),
      { source: otherSource },
    );
    const unassignedPattern = AF.createPattern(DF.variable('s'), DF.namedNode('ex:r'), DF.variable('o'));

    const { operation, context: contextOut } = await actor.run({
      operation: AF.createJoin([ viewPattern, skolemizedViewPattern, otherPattern, unassignedPattern ]),
      context,
    });
    expect(operation).toEqual(AF.createJoin([
      AF.createValues([ DF.variable('a') ], []),
      AF.createValues([ DF.variable('b') ], []),
      otherPattern,
      unassignedPattern,
    ]));
    expect(unfoldPattern).toHaveBeenCalledWith(viewPattern, context);
    expect(unfoldPattern).toHaveBeenCalledWith(skolemizedViewPattern, context);
    expect(contextOut).toBe(context);
  });

  it('should unfold the patterns of an EXISTS', async() => {
    const pattern = AF.createPattern(DF.variable('s'), DF.namedNode('ex:p'), DF.variable('o'));
    const createOperation = (existsInput: Algebra.Operation): Algebra.Operation =>
      AF.createFilter(AF.createNop(), AF.createExistenceExpression(true, existsInput));

    const { operation } = await actor
      .run({ operation: createOperation(assignOperationSource(pattern, { source: viewSource })), context });
    expect(operation).toEqual(createOperation(AF.createValues([ DF.variable('s') ], [])));
  });

  it('should keep an operation without views among the query sources', async() => {
    const pattern = AF.createPattern(DF.variable('s'), DF.namedNode('ex:p'), DF.variable('o'));
    const operation = AF.createProject(
      AF.createBgp([ assignOperationSource(pattern, { source: otherSource }) ]),
      [ DF.variable('s') ],
    );
    await expect(actor.run({ operation, context })).resolves.toMatchObject({ operation });
    // Without views, the operation is not even copied
    for (const querySources of [ undefined, [{ source: otherSource }]]) {
      const contextWithoutViews = context.set(KeysQueryOperation.querySources, querySources);
      await expect(actor.run({ operation, context: contextWithoutViews })).resolves.toEqual({
        operation,
        context: contextWithoutViews,
      });
    }
  });

  it('should unfold the SOURCE operations of logical sources that are views, and assign the others', async() => {
    const viewMappingSource = createMappingSource('view.csv', 'a');
    const otherMappingSource = createMappingSource('other.csv', 'b');
    const assignedMappingSource = assignOperationSource(createMappingSource('view.csv', 'c'), { source: otherSource });
    const { operation } = await actor.run({
      operation: AF.createJoin([ viewMappingSource, otherMappingSource, assignedMappingSource ]),
      context,
    });
    expect(operation).toEqual(AF.createJoin([
      AF.createValues([ DF.variable('a') ], []),
      assignOperationSource(otherMappingSource, { source: otherSource }),
      assignedMappingSource,
    ]));
    // A SOURCE operation with a query source is evaluated on that source
    expect(mediateQuerySourceIdentify.mock.calls.map(([{ querySourceUnidentified }]) => querySourceUnidentified))
      .toEqual([ viewMappingSource, otherMappingSource ].map(getUnidentifiedLogicalSource));
    expect(mediateQuerySourceIdentify.mock.calls[0][0].context).toBe(context);
    expect(unfoldMappingSource).toHaveBeenCalledWith(viewMappingSource, context);
  });

  it('should identify a logical source once for the SOURCE operations of it in the same context', async() => {
    const sourceContext = new ActionContext();
    const withContext = (mappingSource: MappingSource, otherContext?: ActionContext): MappingSource =>
      ({ ...mappingSource, metadata: { sourceContext: otherContext ?? sourceContext }});
    const mappingSources = [
      withContext(createMappingSource('other.csv', 'a')),
      withContext(createMappingSource('other.csv', 'b')),
      withContext(createMappingSource('other.csv', 'c'), new ActionContext()),
      withContext({ ...createMappingSource('other.csv', 'd'), iterator: '$' }),
    ];
    const { operation } = await actor.run({ operation: AF.createJoin(mappingSources), context });
    // The first two share their identification, unlike those of another context or iterator
    expect(mediateQuerySourceIdentify).toHaveBeenCalledTimes(3);
    expect(getOperationSource((<Algebra.Join> operation).input[0]))
      .toBe(getOperationSource((<Algebra.Join> operation).input[1]));
  });

  it('should unfold the SOURCE operations that the patterns of a view unfold into', async() => {
    unfoldPattern
      .mockImplementation(pattern => createMappingSource('view.csv', (<RDF.Variable> pattern.subject).value));
    const pattern = AF.createPattern(DF.variable('s'), DF.namedNode('ex:p'), DF.variable('o'));
    const { operation } = await actor
      .run({ operation: assignOperationSource(pattern, { source: viewSource }), context });
    expect(operation).toEqual(AF.createValues([ DF.variable('s') ], []));
  });

  it('should unfold the patterns over views that the patterns of a view unfold into', async() => {
    // The view unfolds a pattern with ex:p into one with ex:q over itself, which it unfolds into no values
    unfoldPattern.mockImplementation(pattern => pattern.predicate.value === 'ex:p' ?
      assignOperationSource(AF.createPattern(pattern.subject, DF.namedNode('ex:q'), pattern.object), {
        source: viewSource,
      }) :
      AF.createValues([ <RDF.Variable> pattern.subject ], []));
    const pattern = AF.createPattern(DF.variable('s'), DF.namedNode('ex:p'), DF.variable('o'));
    const { operation } = await actor
      .run({ operation: assignOperationSource(pattern, { source: viewSource }), context });
    expect(operation).toEqual(AF.createValues([ DF.variable('s') ], []));
    expect(unfoldPattern).toHaveBeenCalledTimes(2);
  });

  it('should unfold the views that a SOURCE operation of a view unfolds into', async() => {
    // The logical source view.csv unfolds into a pattern over the view of patterns, which unfolds into no values
    const pattern = AF.createPattern(DF.variable('s'), DF.namedNode('ex:p'), DF.variable('o'));
    unfoldMappingSource.mockResolvedValue(assignOperationSource(pattern, { source: viewSource }));
    // A view of a query need not be among the sources of the query
    const { operation } = await actor.run({
      operation: createMappingSource('view.csv', 'a'),
      context: context.delete(KeysQueryOperation.querySources),
    });
    expect(operation).toEqual(AF.createValues([ DF.variable('s') ], []));
  });
});
