import type { MediatorDereference } from '@comunica/bus-dereference';
import type { MediatorMergeBindingsContext } from '@comunica/bus-merge-bindings-context';
import type {
  IActionQuerySourceIdentifyLogicalSource,
  IActorQuerySourceIdentifyLogicalSourceArgs,
  IActorQuerySourceIdentifyLogicalSourceOutput,
} from '@comunica/bus-query-source-identify-logical-source';
import { ActorQuerySourceIdentifyLogicalSource } from '@comunica/bus-query-source-identify-logical-source';
import type { MediatorResolveMappingSource } from '@comunica/bus-resolve-mapping-source';
import type { IActorTest, TestResult } from '@comunica/core';
import { passTestVoidWithSideData } from '@comunica/core';
import { RmlAlgebra } from '@comunica/utils-mapping';
import { Readable } from 'readable-stream';
import type { ReferenceFormulationActor } from './QuerySourceLogicalSourceDocument';
import { QuerySourceLogicalSourceDocument } from './QuerySourceLogicalSourceDocument';

/**
 * A comunica Document Query Source Identify Logical Source Actor.
 * It identifies the logical sources of documents, such as CSV or JSON files, of which the actor of their reference
 * formulation on the Resolve Mapping Source bus reads the records.
 */
export class ActorQuerySourceIdentifyLogicalSourceDocument
  extends ActorQuerySourceIdentifyLogicalSource<ReferenceFormulationActor> {
  public readonly sourceTypes: string[] = [ RmlAlgebra.SourceTypes.DOCUMENT ];
  public readonly mediatorDereference: MediatorDereference;
  public readonly mediatorResolveMappingSource: MediatorResolveMappingSource;
  public readonly mediatorMergeBindingsContext: MediatorMergeBindingsContext;

  public constructor(args: IActorQuerySourceIdentifyLogicalSourceDocumentArgs) {
    super(args);
    this.mediatorDereference = args.mediatorDereference;
    this.mediatorResolveMappingSource = args.mediatorResolveMappingSource;
    this.mediatorMergeBindingsContext = args.mediatorMergeBindingsContext;
  }

  public async testLogicalSource(
    { logicalSource, context }: IActionQuerySourceIdentifyLogicalSource,
  ): Promise<TestResult<IActorTest, ReferenceFormulationActor>> {
    // The actor of the reference formulation is found before any data is fetched.
    // An actor on the bus only tests the reference formulation, so it needs no data yet.
    const referenceFormulationActor = await this.mediatorResolveMappingSource.mediateActor({
      referenceFormulation: logicalSource.referenceFormulation,
      data: Readable.from([]),
      references: [],
      context,
    });
    return referenceFormulationActor.isFailed() ?
      referenceFormulationActor :
      passTestVoidWithSideData(referenceFormulationActor.get());
  }

  public async run(
    { logicalSource }: IActionQuerySourceIdentifyLogicalSource,
    referenceFormulationActor: ReferenceFormulationActor,
  ): Promise<IActorQuerySourceIdentifyLogicalSourceOutput> {
    return {
      source: new QuerySourceLogicalSourceDocument(
        logicalSource.value,
        logicalSource.referenceFormulation,
        referenceFormulationActor,
        this.mediatorDereference,
        this.mediatorMergeBindingsContext,
      ),
    };
  }
}

export interface IActorQuerySourceIdentifyLogicalSourceDocumentArgs
  extends IActorQuerySourceIdentifyLogicalSourceArgs<ReferenceFormulationActor> {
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
