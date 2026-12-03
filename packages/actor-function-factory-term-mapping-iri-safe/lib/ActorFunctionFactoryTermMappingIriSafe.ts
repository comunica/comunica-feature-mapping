import type {
  IActionFunctionFactory,
  IActorFunctionFactoryArgs,
  IActorFunctionFactoryOutput,
  IActorFunctionFactoryOutputTerm,
} from '@comunica/bus-function-factory';
import { ActorFunctionFactoryDedicated } from '@comunica/bus-function-factory';
import { TermFunctionMappingIriSafe } from './TermFunctionMappingIriSafe';

/**
 * A comunica TermFunctionMappingIriSafe Function Factory Actor.
 */
export class ActorFunctionFactoryTermMappingIriSafe extends ActorFunctionFactoryDedicated {
  public constructor(args: IActorFunctionFactoryArgs) {
    super({
      ...args,
      functionNames: [ TermFunctionMappingIriSafe.FUNCTION_NAME ],
      termFunction: true,
    });
  }

  public async run<T extends IActionFunctionFactory>(_: T):
  Promise<T extends { requireTermExpression: true } ? IActorFunctionFactoryOutputTerm : IActorFunctionFactoryOutput> {
    return new TermFunctionMappingIriSafe();
  }
}
