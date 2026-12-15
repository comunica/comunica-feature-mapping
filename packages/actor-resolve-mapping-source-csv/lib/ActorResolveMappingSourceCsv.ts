import type {
  IActionResolveMappingSource,
  IActorResolveMappingSourceArgs,
  IActorResolveMappingSourceOutput,
} from '@comunica/bus-resolve-mapping-source';
import { ActorResolveMappingSource, RML_REFERENCE_FORMULATION_CSV } from '@comunica/bus-resolve-mapping-source';
import { MappingSourceResolverCsv } from './MappingSourceResolverCsv';

/**
 * A comunica CSV Resolve Mapping Source Actor.
 */
export class ActorResolveMappingSourceCsv extends ActorResolveMappingSource {
  public readonly referenceFormulation = RML_REFERENCE_FORMULATION_CSV;
  private readonly mappingSourceResolver: MappingSourceResolverCsv;

  public constructor(args: IActorResolveMappingSourceCsvArgs) {
    super(args);
    this.mappingSourceResolver = new MappingSourceResolverCsv(args.estimatedBytesPerRecord);
  }

  public async run(_action: IActionResolveMappingSource): Promise<IActorResolveMappingSourceOutput> {
    return { mappingSourceResolver: this.mappingSourceResolver };
  }
}

export interface IActorResolveMappingSourceCsvArgs extends IActorResolveMappingSourceArgs {
  /**
   * The assumed average size of a CSV record in bytes, to estimate the number of records from the size of the data.
   * @default {100}
   */
  estimatedBytesPerRecord: number;
}
