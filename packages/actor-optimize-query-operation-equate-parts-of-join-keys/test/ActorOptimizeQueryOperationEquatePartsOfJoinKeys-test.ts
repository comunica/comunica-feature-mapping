import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { datatypeString, FUNCTION_MAPPING_TO_LITERAL } from '@comunica/utils-mapping';
import { DataFactory } from 'rdf-data-factory';
import { ActorOptimizeQueryOperationEquatePartsOfJoinKeys } from '../lib';
import '@comunica/utils-jest';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);

describe('ActorOptimizeQueryOperationEquatePartsOfJoinKeys', () => {
  let actor: ActorOptimizeQueryOperationEquatePartsOfJoinKeys;
  let context: IActionContext;

  beforeEach(() => {
    actor = new ActorOptimizeQueryOperationEquatePartsOfJoinKeys({ name: 'actor', bus: new Bus({ name: 'bus' }) });
    context = new ActionContext({ [KeysInitQuery.dataFactory.name]: DF });
  });

  it('should be an ActorOptimizeQueryOperation', () => {
    expect(actor).toBeInstanceOf(ActorOptimizeQueryOperation);
  });

  it('should always test', async() => {
    await expect(actor.test({ operation: AF.createNop(), context })).resolves.toPassTestVoid();
  });

  it('should let the operands of a join bind the part of a join key of the same template', async() => {
    const [ x, y, key ] = [ 'x', 'y', 'key' ].map(name => DF.variable(name));
    const bindKey = (variable: typeof x): ReturnType<typeof AF.createExtend> => AF.createExtend(
      AF.createValues([ variable ], [{ [variable.value]: DF.literal('1') }]),
      key,
      AF.createNamedExpression(DF.namedNode(FUNCTION_MAPPING_TO_LITERAL), [
        AF.createTermExpression(datatypeString),
        AF.createTermExpression(DF.literal('stop ')),
        AF.createTermExpression(variable),
      ]),
    );
    const { operation } = await actor.run({ operation: AF.createJoin([ bindKey(x), bindKey(y) ]), context });
    expect(JSON.stringify(operation)).toContain('"value":"keyPart0"');
  });
});
