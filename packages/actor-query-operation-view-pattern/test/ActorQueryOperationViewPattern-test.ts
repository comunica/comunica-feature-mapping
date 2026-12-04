import { QuerySourceSkolemized } from '@comunica/actor-optimize-query-operation-query-source-skolemize';
import type { IActionQueryOperation, MediatorQueryOperation } from '@comunica/bus-query-operation';
import { ActorQueryOperation } from '@comunica/bus-query-operation';
import { ActionContext, Bus } from '@comunica/core';
import type { Bindings, IActionContext, IQueryOperationResult, IQuerySource } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import type { IQuerySourceView } from '@comunica/utils-mapping';
import { MetadataValidationState } from '@comunica/utils-metadata';
import { assignOperationSource } from '@comunica/utils-query-operation';
import type * as RDF from '@rdfjs/types';
import { ArrayIterator } from 'asynciterator';
import { DataFactory } from 'rdf-data-factory';
import { ActorQueryOperationViewPattern } from '../lib/ActorQueryOperationViewPattern';
import '@comunica/utils-jest';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);

describe('ActorQueryOperationViewPattern', () => {
  const pattern = AF.createPattern(DF.variable('s'), DF.namedNode('ex:p'), DF.variable('o'));
  const failMessage = 'actor requires a quad pattern that is assigned to a view.';

  let actor: ActorQueryOperationViewPattern;
  let context: IActionContext;
  let unfoldPattern: jest.Mock<Algebra.Operation, [Algebra.Pattern, IActionContext]>;
  let viewSource: IQuerySourceView;
  let mediateQueryOperation: jest.Mock<Promise<IQueryOperationResult>, [IActionQueryOperation]>;
  let result: IQueryOperationResult;

  beforeEach(() => {
    // The view unfolds a pattern into no values for its subject
    unfoldPattern = jest.fn<Algebra.Operation, [Algebra.Pattern, IActionContext]>(
      viewPattern => AF.createValues([ <RDF.Variable> viewPattern.subject ], []),
    );
    const view: Pick<IQuerySourceView, 'unfoldPattern'> = { unfoldPattern };
    viewSource = <IQuerySourceView> view;
    result = {
      type: 'bindings',
      bindingsStream: new ArrayIterator<Bindings>([], { autoStart: false }),
      metadata: async() => ({
        state: new MetadataValidationState(),
        cardinality: { type: 'exact', value: 0 },
        variables: [{ variable: DF.variable('s'), canBeUndef: false }],
      }),
    };
    mediateQueryOperation = jest.fn<Promise<IQueryOperationResult>, [IActionQueryOperation]>(async() => result);
    const mediatorQueryOperation: Pick<MediatorQueryOperation, 'mediate'> = { mediate: mediateQueryOperation };
    actor = new ActorQueryOperationViewPattern({
      name: 'actor',
      bus: new Bus({ name: 'bus' }),
      mediatorQueryOperation: <MediatorQueryOperation> mediatorQueryOperation,
    });
    context = new ActionContext();
  });

  it('should be an ActorQueryOperation', () => {
    expect(actor).toBeInstanceOf(ActorQueryOperation);
  });

  it('should test on the patterns that are assigned to a view, and pass both on', async() => {
    const operation = assignOperationSource(pattern, { source: viewSource });
    const testResult = await actor.test({ operation, context });
    // Without requests, it is chosen over the actor that queries sources, which also passes
    expect(testResult).toPassTest({ httpRequests: 0 });
    expect(testResult.getSideData()).toEqual({ pattern: operation, view: viewSource });

    // All sources are wrapped to skolemize their blank nodes
    const skolemized = assignOperationSource(pattern, { source: new QuerySourceSkolemized(viewSource, '0') });
    expect((await actor.test({ operation: skolemized, context })).getSideData())
      .toEqual({ pattern: skolemized, view: viewSource });
  });

  it('should not test on other operations', async() => {
    const other: Pick<IQuerySource, 'referenceValue'> = { referenceValue: 'other' };
    await expect(actor.test({ operation: pattern, context })).resolves.toFailTest(failMessage);
    await expect(actor.test({ operation: assignOperationSource(pattern, { source: <IQuerySource> other }), context }))
      .resolves.toFailTest(failMessage);
    await expect(actor.test({ operation: assignOperationSource(AF.createNop(), { source: viewSource }), context }))
      .resolves.toFailTest(failMessage);
  });

  it('should evaluate the operation that the view unfolds the pattern into', async() => {
    const operation = assignOperationSource(pattern, { source: viewSource });
    await expect(actor.run({ operation, context }, { pattern: operation, view: viewSource })).resolves.toBe(result);
    expect(unfoldPattern).toHaveBeenCalledWith(operation, context);
    expect(mediateQueryOperation)
      .toHaveBeenCalledWith({ operation: AF.createValues([ DF.variable('s') ], []), context });
  });
});
