import {
  QuerySourceSkolemized,
} from '@comunica/actor-optimize-query-operation-query-source-skolemize';
import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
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
    context = new ActionContext({ [KeysInitQuery.dataFactory.name]: DF });
    // The view unfolds a pattern into the values of two variables that it creates
    viewSource = {
      unfoldPattern: jest.fn((_, createVariable) => AF.createValues([ createVariable(), createVariable() ], [])),
    };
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
      AF.createPattern(DF.variable('view0'), DF.namedNode('ex:p'), DF.variable('o')),
      { source: viewSource },
    );
    const skolemizedViewPattern = assignOperationSource(
      AF.createPattern(DF.variable('view2'), DF.namedNode('ex:q'), DF.variable('o')),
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
    // The created variables are those that the whole operation does not have
    expect(operation).toEqual(AF.createJoin([
      AF.createValues([ DF.variable('view1'), DF.variable('view3') ], []),
      AF.createValues([ DF.variable('view4'), DF.variable('view5') ], []),
      otherPattern,
      unassignedPattern,
    ]));
    expect(viewSource.unfoldPattern).toHaveBeenCalledWith(viewPattern, expect.any(Function));
    expect(viewSource.unfoldPattern).toHaveBeenCalledWith(skolemizedViewPattern, expect.any(Function));
    expect(contextOut).toBe(context);
  });

  it('should keep an operation without views', async() => {
    const pattern = AF.createPattern(DF.variable('s'), DF.namedNode('ex:p'), DF.variable('o'));
    const operation = AF.createProject(
      AF.createBgp([ assignOperationSource(pattern, { source: otherSource }) ]),
      [ DF.variable('s') ],
    );
    // Without views, the data factory to create variables with is not needed
    await expect(actor.run({ operation, context: new ActionContext() })).resolves.toMatchObject({ operation });
  });
});
