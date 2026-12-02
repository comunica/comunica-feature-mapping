import type {
  IActionFunctionFactory,
  IActorFunctionFactoryArgs,
  IActorFunctionFactoryOutput,
  IActorFunctionFactoryOutputTerm,
} from '@comunica/bus-function-factory';
import { ActorFunctionFactoryDedicated } from '@comunica/bus-function-factory';
import { ExpressionFunctionMappingToLiteral } from './ExpressionFunctionMappingToLiteral';

/**
 * A comunica ExpressionFunctionMappingToLiteral Function Factory Actor.
 */
export class ActorFunctionFactoryExpressionMappingToLiteral extends ActorFunctionFactoryDedicated {
  public constructor(args: IActorFunctionFactoryArgs) {
    super({
      ...args,
      functionNames: [ ExpressionFunctionMappingToLiteral.FUNCTION_NAME ],
      termFunction: false,
    });
  }

  public async run<T extends IActionFunctionFactory>(_: T):
  Promise<T extends { requireTermExpression: true } ? IActorFunctionFactoryOutputTerm : IActorFunctionFactoryOutput> {
    return <T extends { requireTermExpression: true } ?
      IActorFunctionFactoryOutputTerm :
      IActorFunctionFactoryOutput> <unknown> new ExpressionFunctionMappingToLiteral();
  }
}
