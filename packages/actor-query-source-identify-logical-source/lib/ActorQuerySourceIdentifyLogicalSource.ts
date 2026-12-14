import type {
  IActionQuerySourceIdentify,
  IActorQuerySourceIdentifyArgs,
  IActorQuerySourceIdentifyOutput,
} from '@comunica/bus-query-source-identify';
import { ActorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import type { MediatorQuerySourceIdentifyLogicalSource } from '@comunica/bus-query-source-identify-logical-source';
import type { IActorTest, TestResult } from '@comunica/core';
import { failTest, passTestVoidWithSideData } from '@comunica/core';
import type { IQuerySourceUnidentifiedLogicalSource } from '@comunica/utils-mapping';
import { isQuerySourceUnidentifiedLogicalSource, QUERY_SOURCE_TYPE_LOGICAL_SOURCE } from '@comunica/utils-mapping';

/**
 * A comunica Logical Source Query Source Identify Actor.
 * It identifies the logical sources of mappings with the actor of their source type and reference formulation on the
 * Query Source Identify Logical Source bus, as the hypermedia actor identifies hypermedia sources.
 */
export class ActorQuerySourceIdentifyLogicalSource
  extends ActorQuerySourceIdentify<IQuerySourceUnidentifiedLogicalSource> {
  public readonly mediatorQuerySourceIdentifyLogicalSource: MediatorQuerySourceIdentifyLogicalSource;

  public constructor(args: IActorQuerySourceIdentifyLogicalSourceArgs) {
    super(args);
    this.mediatorQuerySourceIdentifyLogicalSource = args.mediatorQuerySourceIdentifyLogicalSource;
  }

  public async test(
    action: IActionQuerySourceIdentify,
  ): Promise<TestResult<IActorTest, IQuerySourceUnidentifiedLogicalSource>> {
    const { querySourceUnidentified } = action;
    if (!isQuerySourceUnidentifiedLogicalSource(querySourceUnidentified)) {
      return failTest(`${this.name} requires a query source of type ${QUERY_SOURCE_TYPE_LOGICAL_SOURCE}.`);
    }
    return passTestVoidWithSideData(querySourceUnidentified);
  }

  public async run(
    action: IActionQuerySourceIdentify,
    logicalSource: IQuerySourceUnidentifiedLogicalSource,
  ): Promise<IActorQuerySourceIdentifyOutput> {
    const { source } = await this.mediatorQuerySourceIdentifyLogicalSource
      .mediate({ logicalSource, context: action.context });
    return { querySource: { source, context: logicalSource.context }};
  }
}

export interface IActorQuerySourceIdentifyLogicalSourceArgs
  extends IActorQuerySourceIdentifyArgs<IQuerySourceUnidentifiedLogicalSource> {
  /**
   * The mediator to identify a logical source with the actor of its source type and reference formulation.
   */
  mediatorQuerySourceIdentifyLogicalSource: MediatorQuerySourceIdentifyLogicalSource;
}
