import type { MediatorQueryOperation } from '@comunica/bus-query-operation';
import { ActorQueryOperation } from '@comunica/bus-query-operation';
import type {
  IActionQuerySourceIdentify,
  IActorQuerySourceIdentifyOutput,
  MediatorQuerySourceIdentify,
} from '@comunica/bus-query-source-identify';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext, IQueryOperationResult, IQuerySource, IQuerySourceWrapper } from '@comunica/types';
import { MappingAlgebraFactory, RmlAlgebra } from '@comunica/utils-mapping';
import { assignOperationSource, getOperationSource } from '@comunica/utils-query-operation';
import { DataFactory } from 'rdf-data-factory';
import { ActorQueryOperationMappingSource } from '../lib/ActorQueryOperationMappingSource';
import '@comunica/utils-jest';

const DF = new DataFactory();
const AF = new MappingAlgebraFactory(DF);

describe('ActorQueryOperationMappingSource', () => {
  let actor: ActorQueryOperationMappingSource;
  let context: IActionContext;
  let mediateQueryOperation: jest.Mock;
  let mediateQuerySourceIdentify: jest.Mock<Promise<IActorQuerySourceIdentifyOutput>, [IActionQuerySourceIdentify]>;
  const logicalSource = {
    sourceType: RmlAlgebra.SourceTypes.DOCUMENT,
    sourceUrl: 'people.json',
    referenceFormulation: 'http://w3id.org/rml/JSONPath',
  };
  const operation = AF.createMappingSource({ ...logicalSource, iterator: '$.a[*]' }, []);
  const querySource: IQuerySourceWrapper = { source: <IQuerySource> <unknown> {
    referenceValue: 'people.json',
    referenceFormulation: 'http://w3id.org/rml/JSONPath',
  }};
  const result = <IQueryOperationResult> <unknown> { type: 'bindings' };

  beforeEach(() => {
    mediateQueryOperation = jest.fn(async() => result);
    mediateQuerySourceIdentify = jest.fn<Promise<IActorQuerySourceIdentifyOutput>, [IActionQuerySourceIdentify]>(
      async() => ({ querySource }),
    );
    actor = new ActorQueryOperationMappingSource({
      name: 'actor',
      bus: new Bus({ name: 'bus' }),
      mediatorQueryOperation: <MediatorQueryOperation> <unknown> { mediate: mediateQueryOperation },
      mediatorQuerySourceIdentify: <MediatorQuerySourceIdentify> <unknown> { mediate: mediateQuerySourceIdentify },
    });
    context = new ActionContext({ [KeysInitQuery.dataFactory.name]: DF });
  });

  it('should be an ActorQueryOperation', () => {
    expect(actor).toBeInstanceOf(ActorQueryOperation);
  });

  describe('test', () => {
    it('should pass on a SOURCE operation without query source', async() => {
      await expect(actor.test({ operation, context })).resolves.toPassTestVoid();
    });

    it('should fail on a SOURCE operation with a query source, which evaluates it', async() => {
      await expect(actor.test({ operation: assignOperationSource(operation, querySource), context }))
        .resolves.toFailTest('actor requires a SOURCE operation without query source.');
    });

    it('should fail on other operations', async() => {
      await expect(actor.test({ operation: AF.createNop(), context })).resolves
        .toFailTest('Actor actor only supports mappingsource operations, but got nop');
    });
  });

  describe('run', () => {
    it('should identify the logical source, and evaluate the operation on it', async() => {
      await expect(actor.run({ operation, context }, undefined)).resolves.toBe(result);
      expect(mediateQuerySourceIdentify).toHaveBeenCalledTimes(1);
      const [{ querySourceUnidentified, context: identifyContext }] = mediateQuerySourceIdentify.mock.calls[0];
      expect(querySourceUnidentified).toEqual({
        type: 'logicalSource',
        sourceType: 'document',
        value: 'people.json',
        referenceFormulation: 'http://w3id.org/rml/JSONPath',
        iterator: '$.a[*]',
        context: undefined,
      });
      expect(identifyContext.get(KeysInitQuery.dataFactory)).toBe(DF);
      expect(mediateQueryOperation).toHaveBeenCalledTimes(1);
      const [{ operation: assigned, context: assignedContext }] = mediateQueryOperation.mock.calls[0];
      expect(getOperationSource(assigned)).toBe(querySource);
      expect(assigned).toMatchObject(operation);
      expect(assignedContext).toBe(identifyContext);
      // The operation itself is not changed
      expect(getOperationSource(operation)).toBeUndefined();
    });

    it('should identify the logical source with the context of the operation', async() => {
      const sourceContext = new ActionContext({ a: 'b' });
      await actor.run({ operation: { ...operation, metadata: { sourceContext }}, context }, undefined);
      expect(mediateQuerySourceIdentify).toHaveBeenCalledWith(expect.objectContaining({
        querySourceUnidentified: expect.objectContaining({ context: sourceContext }),
      }));
    });
  });
});
