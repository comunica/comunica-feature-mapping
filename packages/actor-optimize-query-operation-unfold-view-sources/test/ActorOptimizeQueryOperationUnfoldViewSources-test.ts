import {
  QuerySourceSkolemized,
} from '@comunica/actor-optimize-query-operation-query-source-skolemize';
import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext, IQuerySourceWrapper } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { assignOperationSource } from '@comunica/utils-query-operation';
import { DataFactory } from 'rdf-data-factory';
import {
  ActorOptimizeQueryOperationUnfoldViewSources,
} from '../lib/ActorOptimizeQueryOperationUnfoldViewSources';
import '@comunica/utils-jest';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);

describe('ActorOptimizeQueryOperationUnfoldViewSources', () => {
  let actor: ActorOptimizeQueryOperationUnfoldViewSources;
  let context: IActionContext;
  let viewSource: any;
  let otherSource: any;

  beforeEach(() => {
    actor = new ActorOptimizeQueryOperationUnfoldViewSources({ name: 'actor', bus: new Bus({ name: 'bus' }) });
    context = new ActionContext();
    // The view unfolds a pattern into no values for its subject
    viewSource = { unfoldPattern: jest.fn(pattern => AF.createValues([ pattern.subject ], [])) };
    otherSource = { queryBindings: jest.fn() };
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
    expect(viewSource.unfoldPattern).toHaveBeenCalledWith(viewPattern, context);
    expect(viewSource.unfoldPattern).toHaveBeenCalledWith(skolemizedViewPattern, context);
    expect(contextOut).toBe(context);
  });

  it('should assign the links of property paths to the view, without skolemization', async() => {
    const skolemized = { source: new QuerySourceSkolemized(viewSource, '0'), context: new ActionContext({ a: 'b' }) };
    const view = { source: viewSource, context: skolemized.context };
    const createPath = (predicate: Algebra.Link | Algebra.Nps, source: IQuerySourceWrapper): Algebra.Operation =>
      AF.createPath(DF.variable('s'), assignOperationSource(predicate, source), DF.variable('o'));
    const createOperation = (source: IQuerySourceWrapper): Algebra.Operation => AF.createJoin([
      createPath(AF.createLink(DF.namedNode('ex:p')), source),
      createPath(AF.createNps([ DF.namedNode('ex:p') ]), source),
      createPath(AF.createLink(DF.namedNode('ex:p')), { source: otherSource }),
    ]);

    const { operation } = await actor.run({ operation: createOperation(skolemized), context });
    expect(operation).toEqual(createOperation(view));
    expect(viewSource.unfoldPattern).not.toHaveBeenCalled();
  });

  it('should unfold the patterns of an EXISTS', async() => {
    const pattern = AF.createPattern(DF.variable('s'), DF.namedNode('ex:p'), DF.variable('o'));
    const createOperation = (existsInput: Algebra.Operation): Algebra.Operation =>
      AF.createFilter(AF.createNop(), AF.createExistenceExpression(true, existsInput));

    const { operation } = await actor
      .run({ operation: createOperation(assignOperationSource(pattern, { source: viewSource })), context });
    expect(operation).toEqual(createOperation(AF.createValues([ DF.variable('s') ], [])));
  });

  it('should keep an operation without views', async() => {
    const pattern = AF.createPattern(DF.variable('s'), DF.namedNode('ex:p'), DF.variable('o'));
    const operation = AF.createProject(
      AF.createBgp([ assignOperationSource(pattern, { source: otherSource }) ]),
      [ DF.variable('s') ],
    );
    await expect(actor.run({ operation, context })).resolves.toMatchObject({ operation });
  });
});
