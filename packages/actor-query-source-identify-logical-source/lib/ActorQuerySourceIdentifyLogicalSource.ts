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
import { failTest, passTestVoidWithSideData } from '@comunica/core';
import type { IQuerySourceUnidentifiedLogicalSource } from '@comunica/utils-mapping';
import { isQuerySourceUnidentifiedLogicalSource, QUERY_SOURCE_TYPE_LOGICAL_SOURCE } from '@comunica/utils-mapping';
import { QuerySourceLogicalSource } from './QuerySourceLogicalSource';
import { SharedRecords } from './SharedRecords';

/**
 * A comunica Logical Source Query Source Identify Actor.
 * It identifies the logical sources of mappings, which evaluate the source operator of the RML algebra.
 */
export class ActorQuerySourceIdentifyLogicalSource
  extends ActorQuerySourceIdentify<IQuerySourceUnidentifiedLogicalSource> {
  public readonly mediatorDereference: MediatorDereference;
  public readonly mediatorResolveMappingSource: MediatorResolveMappingSource;
  public readonly mediatorMergeBindingsContext: MediatorMergeBindingsContext;

  private readonly sharedRecords = new SharedRecords();

  public constructor(args: IActorQuerySourceIdentifyLogicalSourceArgs) {
    super(args);
    this.mediatorDereference = args.mediatorDereference;
    this.mediatorResolveMappingSource = args.mediatorResolveMappingSource;
    this.mediatorMergeBindingsContext = args.mediatorMergeBindingsContext;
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
    { value, referenceFormulation, context }: IQuerySourceUnidentifiedLogicalSource,
  ): Promise<IActorQuerySourceIdentifyOutput> {
    // The resolver is asked for before any data is fetched, so that an unsupported reference formulation fails first
    const { mappingSourceResolver } = await this.mediatorResolveMappingSource
      .mediate({ referenceFormulation, context: action.context });

    return {
      querySource: {
        source: new QuerySourceLogicalSource(
          value,
          mappingSourceResolver,
          this.mediatorDereference,
          this.mediatorMergeBindingsContext,
          this.sharedRecords,
        ),
        context,
      },
    };
  }
}

export interface IActorQuerySourceIdentifyLogicalSourceArgs
  extends IActorQuerySourceIdentifyArgs<IQuerySourceUnidentifiedLogicalSource> {
  /**
   * The mediator to fetch the data of a logical source with.
   */
  mediatorDereference: MediatorDereference;
  /**
   * The mediator to get the resolver of a reference formulation with, which evaluates the iterator and references of
   * a logical source.
   */
  mediatorResolveMappingSource: MediatorResolveMappingSource;
  /**
   * A mediator for creating binding context merge handlers
   */
  mediatorMergeBindingsContext: MediatorMergeBindingsContext;
}
