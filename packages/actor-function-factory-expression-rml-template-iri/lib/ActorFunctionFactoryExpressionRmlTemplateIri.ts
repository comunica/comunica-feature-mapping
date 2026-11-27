import type {
  IActionFunctionFactory,
  IActorFunctionFactoryArgs,
  IActorFunctionFactoryOutput,
  IActorFunctionFactoryOutputTerm,
} from '@comunica/bus-function-factory';
import { ActorFunctionFactoryDedicated } from '@comunica/bus-function-factory';
import { ExpressionFunctionRmlTemplateIri } from './ExpressionFunctionRmlTemplateIri';

/**
 * A comunica ExpressionFunctionRmlTemplateIri Function Factory Actor.
 */
export class ActorFunctionFactoryExpressionRmlTemplateIri extends ActorFunctionFactoryDedicated {
  public constructor(args: IActorFunctionFactoryArgs) {
    super({
      ...args,
      functionNames: [ ExpressionFunctionRmlTemplateIri.FUNCTION_NAME ],
      termFunction: false,
    });
  }

  public async run<T extends IActionFunctionFactory>(_: T):
  Promise<T extends { requireTermExpression: true } ? IActorFunctionFactoryOutputTerm : IActorFunctionFactoryOutput> {
    return <T extends { requireTermExpression: true } ?
      IActorFunctionFactoryOutputTerm :
      IActorFunctionFactoryOutput> <unknown> new ExpressionFunctionRmlTemplateIri();
  }
}
