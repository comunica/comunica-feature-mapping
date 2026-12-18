import type { IActorQuerySourceIdentifyLogicalSourceArgs } from '@comunica/actor-abstract-logical-source';
import { ActorQuerySourceIdentifyLogicalSource } from '@comunica/actor-abstract-logical-source';
import { RML_REFERENCE_FORMULATION_CSV } from '@comunica/utils-mapping';
import { QuerySourceLogicalSourceCsv } from './QuerySourceLogicalSourceCsv';

/**
 * A comunica Query Source Identify actor for logical sources of CSV data.
 */
export class ActorQuerySourceIdentifyLogicalSourceCsv extends ActorQuerySourceIdentifyLogicalSource {
  public readonly referenceFormulation = RML_REFERENCE_FORMULATION_CSV;
  public readonly estimatedBytesPerRecord: number;

  public constructor(args: IActorQuerySourceIdentifyLogicalSourceCsvArgs) {
    super(args);
    this.estimatedBytesPerRecord = args.estimatedBytesPerRecord;
  }

  protected createQuerySource(sourceUrl: string): QuerySourceLogicalSourceCsv {
    return new QuerySourceLogicalSourceCsv(sourceUrl, this, this.estimatedBytesPerRecord);
  }
}

export interface IActorQuerySourceIdentifyLogicalSourceCsvArgs extends IActorQuerySourceIdentifyLogicalSourceArgs {
  /**
   * The assumed average size of a CSV row in bytes, to estimate the number of rows from the size of the data.
   * @default {100}
   */
  estimatedBytesPerRecord: number;
}
