import type { MediatorDereference } from '@comunica/bus-dereference';
import type { MediatorMergeBindingsContext } from '@comunica/bus-merge-bindings-context';
import type {
  IActionQuerySourceIdentify,
  IActorQuerySourceIdentifyArgs,
  IActorQuerySourceIdentifyOutput,
} from '@comunica/bus-query-source-identify';
import { ActorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import type { MediatorResolveMappingSource } from '@comunica/bus-resolve-mapping-source';
import type { IActorTest, TestResult } from '@comunica/core';
import { failTest, passTestVoid } from '@comunica/core';
import type { IQuerySourceUnidentifiedLogicalSource } from '@comunica/utils-mapping';
import { QUERY_SOURCE_TYPE_LOGICAL_SOURCE } from '@comunica/utils-mapping';
import { Readable } from 'readable-stream';
import { QuerySourceLogicalSource } from './QuerySourceLogicalSource';

/**
 * A comunica Logical Source Query Source Identify Actor.
 * It identifies the logical sources of mappings, which evaluate the source operator of the RML algebra.
 */
export class ActorQuerySourceIdentifyLogicalSource extends ActorQuerySourceIdentify {
  public readonly mediatorDereference: MediatorDereference;
  public readonly mediatorResolveMappingSource: MediatorResolveMappingSource;
  public readonly mediatorMergeBindingsContext: MediatorMergeBindingsContext;

  public constructor(args: IActorQuerySourceIdentifyLogicalSourceArgs) {
    super(args);
    this.mediatorDereference = args.mediatorDereference;
    this.mediatorResolveMappingSource = args.mediatorResolveMappingSource;
    this.mediatorMergeBindingsContext = args.mediatorMergeBindingsContext;
  }

  public async test(action: IActionQuerySourceIdentify): Promise<TestResult<IActorTest>> {
    if (action.querySourceUnidentified.type !== QUERY_SOURCE_TYPE_LOGICAL_SOURCE) {
      return failTest(`${this.name} requires a query source of type ${QUERY_SOURCE_TYPE_LOGICAL_SOURCE}.`);
    }
    return passTestVoid();
  }

  public async run(action: IActionQuerySourceIdentify): Promise<IActorQuerySourceIdentifyOutput> {
    const { value, referenceFormulation, context } =
      <IQuerySourceUnidentifiedLogicalSource> action.querySourceUnidentified;

    // Find the actor of the reference formulation before any data is fetched, so that an unsupported one fails first.
    // An actor on the bus only tests the reference formulation, so it needs no data yet.
    const referenceFormulationActor = (await this.mediatorResolveMappingSource.mediateActor({
      referenceFormulation,
      data: Readable.from([]),
      references: [],
      context: action.context,
    })).getOrThrow();

    return {
      querySource: {
        source: new QuerySourceLogicalSource(
          value,
          referenceFormulation,
          referenceFormulationActor,
          this.mediatorDereference,
          this.mediatorMergeBindingsContext,
        ),
        context,
      },
    };
  }
}

export interface IActorQuerySourceIdentifyLogicalSourceArgs extends IActorQuerySourceIdentifyArgs {
  /**
   * The mediator to fetch the data of a logical source with.
   */
  mediatorDereference: MediatorDereference;
  /**
   * The mediator to evaluate the iterator and references of a logical source with.
   */
  mediatorResolveMappingSource: MediatorResolveMappingSource;
  /**
   * A mediator for creating binding context merge handlers
   */
  mediatorMergeBindingsContext: MediatorMergeBindingsContext;
}
