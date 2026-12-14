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
import {
  isQuerySourceUnidentifiedLogicalSource,
  QUERY_SOURCE_TYPE_LOGICAL_SOURCE,
  RmlAlgebra,
} from '@comunica/utils-mapping';
import { Readable } from 'readable-stream';
import { QuerySourceLogicalSource } from './QuerySourceLogicalSource';

/**
 * A comunica Logical Source Query Source Identify Actor.
 * It identifies the logical sources of mappings, which evaluate the source operator of the RML algebra.
 */
export class ActorQuerySourceIdentifyLogicalSource
  extends ActorQuerySourceIdentify<IQuerySourceUnidentifiedLogicalSource> {
  public readonly mediatorDereference: MediatorDereference;
  public readonly mediatorResolveMappingSource: MediatorResolveMappingSource;
  public readonly mediatorMergeBindingsContext: MediatorMergeBindingsContext;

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
    // The data of other source types, such as SPARQL endpoints, is not a document to read
    if (querySourceUnidentified.sourceType !== RmlAlgebra.SourceTypes.DOCUMENT) {
      return failTest(`${this.name} does not support source type ${querySourceUnidentified.sourceType}, only ${
        RmlAlgebra.SourceTypes.DOCUMENT}.`);
    }
    return passTestVoidWithSideData(querySourceUnidentified);
  }

  public async run(
    action: IActionQuerySourceIdentify,
    { value, referenceFormulation, context }: IQuerySourceUnidentifiedLogicalSource,
  ): Promise<IActorQuerySourceIdentifyOutput> {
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

export interface IActorQuerySourceIdentifyLogicalSourceArgs
  extends IActorQuerySourceIdentifyArgs<IQuerySourceUnidentifiedLogicalSource> {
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
