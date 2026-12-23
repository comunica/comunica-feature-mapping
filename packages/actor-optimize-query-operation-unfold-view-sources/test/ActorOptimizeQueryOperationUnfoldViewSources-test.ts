import {
  QuerySourceSkolemized,
} from '@comunica/actor-optimize-query-operation-query-source-skolemize';
import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import { KeysInitQuery, KeysQueryOperation } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext, IQuerySource } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import type { IQuerySourceView } from '@comunica/utils-mapping';
import { assignOperationSource } from '@comunica/utils-query-operation';
import type * as RDF from '@rdfjs/types';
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
  let unfoldPattern: jest.Mock<Algebra.Operation, [Algebra.Pattern, IActionContext]>;
  let viewSource: IQuerySourceView;
  let otherSource: IQuerySource;

  beforeEach(() => {
    actor = new ActorOptimizeQueryOperationUnfoldViewSources({ name: 'actor', bus: new Bus({ name: 'bus' }) });
    // The view unfolds a pattern into no values for its subject
    unfoldPattern = jest.fn<Algebra.Operation, [Algebra.Pattern, IActionContext]>(
      pattern => AF.createValues([ <RDF.Variable> pattern.subject ], []),
    );
    const view: Pick<IQuerySourceView, 'unfoldPattern'> = { unfoldPattern };
    viewSource = <IQuerySourceView> view;
    const other: Pick<IQuerySource, 'referenceValue'> = { referenceValue: 'other' };
    otherSource = <IQuerySource> other;
    context = new ActionContext({
      [KeysInitQuery.dataFactory.name]: DF,
      [KeysQueryOperation.querySources.name]: [{ source: viewSource }],
    });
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

  it('should unfold a pattern over the graphs of the dataset clause above it', async() => {
    const [ s, g ] = [ 's', 'g' ].map(name => DF.variable(name));
    const [ p, a, b ] = [ 'ex:p', 'ex:a', 'ex:b' ].map(iri => DF.namedNode(iri));
    const createPattern = (source: IQuerySource, graph?: RDF.Term): Algebra.Pattern =>
      assignOperationSource(AF.createPattern(s, p, s, graph), { source });
    const createQuery = (patterns: Algebra.Operation[]): Algebra.Operation =>
      AF.createFrom(AF.createProject(AF.createJoin(patterns, false), [ s ]), [ a, b ], [ b ]);
    const otherPattern = createPattern(otherSource);
    const exists = AF.createFilter(otherPattern, AF.createExistenceExpression(false, createPattern(viewSource)));

    const { operation } = await actor.run({ operation: createQuery([
      createPattern(viewSource),
      createPattern(viewSource, g),
      createPattern(viewSource, a),
      exists,
    ]), context });
    expect(unfoldPattern.mock.calls.map(([ pattern ]) => pattern.graph)).toEqual([ a, b, b ]);
    const unfolded = AF.createValues([ s ], []);
    // The clause itself remains, for the operations over other sources
    expect(operation).toMatchObject(createQuery([
      AF.createUnion([ unfolded, unfolded ]),
      AF.createJoin([ AF.createValues([ g ], [{ g: b }]), unfolded ]),
      AF.createValues([], []),
      exists,
    ]));
  });

  it('should unfold a pattern in the context of its source', async() => {
    const operation = assignOperationSource(
      AF.createPattern(DF.variable('s'), DF.namedNode('ex:p'), DF.variable('o')),
      { source: viewSource, context: new ActionContext().set(KeysQueryOperation.unionDefaultGraph, true) },
    );
    await actor.run({ operation, context });
    expect(unfoldPattern.mock.calls[0][1]).toEqual(context.set(KeysQueryOperation.unionDefaultGraph, true));
  });

  it('should turn a BGP with an unfolded pattern into a join, as a BGP only holds patterns', async() => {
    const viewPattern = assignOperationSource(
      AF.createPattern(DF.variable('a'), DF.namedNode('ex:p'), DF.variable('o')),
      { source: viewSource },
    );
    const otherPattern = assignOperationSource(
      AF.createPattern(DF.variable('s'), DF.namedNode('ex:r'), DF.variable('o')),
      { source: otherSource },
    );
    const { operation } = await actor.run({
      operation: AF.createUnion([ AF.createBgp([ viewPattern, otherPattern ]), AF.createBgp([ otherPattern ]) ]),
      context,
    });
    expect(operation).toEqual(AF.createUnion([
      AF.createJoin([ AF.createValues([ DF.variable('a') ], []), otherPattern ]),
      AF.createBgp([ otherPattern ]),
    ]));
  });

  it('should not unfold the patterns of an EXISTS, into which a solution is still substituted', async() => {
    const pattern = assignOperationSource(
      AF.createPattern(DF.variable('s'), DF.namedNode('ex:p'), DF.variable('o')),
      { source: viewSource },
    );
    const operation = AF.createFilter(AF.createNop(), AF.createExistenceExpression(true, pattern));
    await expect(actor.run({ operation, context })).resolves.toMatchObject({ operation });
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
});
