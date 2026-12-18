import type { MediatorDereference } from '@comunica/bus-dereference';
import type { MediatorExpressionEvaluatorFactory } from '@comunica/bus-expression-evaluator-factory';
import type { MediatorMergeBindingsContext } from '@comunica/bus-merge-bindings-context';
import type {
  IActionQuerySourceIdentify,
  IActorQuerySourceIdentifyArgs,
  IActorQuerySourceIdentifyOutput,
} from '@comunica/bus-query-source-identify';
import { ActorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import type { IActorTest, TestResult } from '@comunica/core';
import { failTest, passTestVoidWithSideData } from '@comunica/core';
import type { IQuerySourceUnidentifiedLogicalSource } from '@comunica/utils-mapping';
import { isQuerySourceUnidentifiedLogicalSource } from '@comunica/utils-mapping';
import type { ILogicalSourceMediators, QuerySourceLogicalSource } from './QuerySourceLogicalSource';

/**
 * A comunica actor that identifies the logical sources of one reference formulation.
 */
export abstract class ActorQuerySourceIdentifyLogicalSource
  extends ActorQuerySourceIdentify<IQuerySourceUnidentifiedLogicalSource>
  implements ILogicalSourceMediators {
  public readonly mediatorDereference: MediatorDereference;
  public readonly mediatorMergeBindingsContext: MediatorMergeBindingsContext;
  public readonly mediatorExpressionEvaluatorFactory: MediatorExpressionEvaluatorFactory;

  public constructor(args: IActorQuerySourceIdentifyLogicalSourceArgs) {
    super(args);
    this.mediatorDereference = args.mediatorDereference;
    this.mediatorMergeBindingsContext = args.mediatorMergeBindingsContext;
    this.mediatorExpressionEvaluatorFactory = args.mediatorExpressionEvaluatorFactory;
  }

  /**
   * The IRI of the reference formulation whose logical sources this actor identifies.
   */
  public abstract readonly referenceFormulation: string;

  public async test(
    action: IActionQuerySourceIdentify,
  ): Promise<TestResult<IActorTest, IQuerySourceUnidentifiedLogicalSource>> {
    const { querySourceUnidentified } = action;
    if (!isQuerySourceUnidentifiedLogicalSource(querySourceUnidentified) ||
      querySourceUnidentified.referenceFormulation !== this.referenceFormulation) {
      return failTest(`${this.name} requires a logical source with reference formulation ${this.referenceFormulation}.`);
    }
    return passTestVoidWithSideData(querySourceUnidentified);
  }

  public async run(
    _action: IActionQuerySourceIdentify,
    { value, context }: IQuerySourceUnidentifiedLogicalSource,
  ): Promise<IActorQuerySourceIdentifyOutput> {
    return { querySource: { source: this.createQuerySource(value), context }};
  }

  /**
   * Create the query source of a logical source, which fetches no data yet.
   * @param sourceUrl The URL or path of the data.
   * @return The query source.
   */
  protected abstract createQuerySource(sourceUrl: string): QuerySourceLogicalSource;
}

export interface IActorQuerySourceIdentifyLogicalSourceArgs
  extends IActorQuerySourceIdentifyArgs<IQuerySourceUnidentifiedLogicalSource>, ILogicalSourceMediators {}
