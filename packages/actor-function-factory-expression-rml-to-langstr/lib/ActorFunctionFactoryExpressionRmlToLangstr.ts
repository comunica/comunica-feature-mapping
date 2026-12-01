import type {
  IActionFunctionFactory,
  IActorFunctionFactoryArgs,
  IActorFunctionFactoryOutput,
  IActorFunctionFactoryOutputTerm,
} from '@comunica/bus-function-factory';
import { ActorFunctionFactoryDedicated } from '@comunica/bus-function-factory';
import { ExpressionFunctionRmlToLangstr } from './ExpressionFunctionRmlToLangstr';

/**
 * A comunica ExpressionFunctionRmlToLangstr Function Factory Actor.
 */
export class ActorFunctionFactoryExpressionRmlToLangstr extends ActorFunctionFactoryDedicated {
  public constructor(args: IActorFunctionFactoryArgs) {
    super({
      ...args,
      functionNames: [ ExpressionFunctionRmlToLangstr.FUNCTION_NAME ],
      // It takes any number of arguments, which the overloads of a term function can not express,
      // and it reads terms and variables without evaluating them asynchronously
      termFunction: false,
    });
  }

  public async run<T extends IActionFunctionFactory>(_: T):
  Promise<T extends { requireTermExpression: true } ? IActorFunctionFactoryOutputTerm : IActorFunctionFactoryOutput> {
    return <T extends { requireTermExpression: true } ?
      IActorFunctionFactoryOutputTerm :
      IActorFunctionFactoryOutput> <unknown> new ExpressionFunctionRmlToLangstr();
  }
}
