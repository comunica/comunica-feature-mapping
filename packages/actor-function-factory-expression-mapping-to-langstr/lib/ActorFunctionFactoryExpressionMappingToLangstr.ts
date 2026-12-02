import type {
  IActionFunctionFactory,
  IActorFunctionFactoryArgs,
  IActorFunctionFactoryOutput,
  IActorFunctionFactoryOutputTerm,
} from '@comunica/bus-function-factory';
import { ActorFunctionFactoryDedicated } from '@comunica/bus-function-factory';
import { ExpressionFunctionMappingToLangstr } from './ExpressionFunctionMappingToLangstr';

/**
 * A comunica ExpressionFunctionMappingToLangstr Function Factory Actor.
 */
export class ActorFunctionFactoryExpressionMappingToLangstr extends ActorFunctionFactoryDedicated {
  public constructor(args: IActorFunctionFactoryArgs) {
    super({
      ...args,
      functionNames: [ ExpressionFunctionMappingToLangstr.FUNCTION_NAME ],
      termFunction: false,
    });
  }

  public async run<T extends IActionFunctionFactory>(_: T):
  Promise<T extends { requireTermExpression: true } ? IActorFunctionFactoryOutputTerm : IActorFunctionFactoryOutput> {
    return <T extends { requireTermExpression: true } ?
      IActorFunctionFactoryOutputTerm :
      IActorFunctionFactoryOutput> <unknown> new ExpressionFunctionMappingToLangstr();
  }
}
