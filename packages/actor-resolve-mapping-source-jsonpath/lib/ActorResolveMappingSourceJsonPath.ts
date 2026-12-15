import type {
  IActionResolveMappingSource,
  IActorResolveMappingSourceArgs,
  IActorResolveMappingSourceOutput,
} from '@comunica/bus-resolve-mapping-source';
import {
  ActorResolveMappingSource,
  RML_REFERENCE_FORMULATION_JSONPATH,
} from '@comunica/bus-resolve-mapping-source';
import { MappingSourceResolverJsonPath } from './MappingSourceResolverJsonPath';

/**
 * A comunica JSONPath Resolve Mapping Source Actor.
 */
export class ActorResolveMappingSourceJsonPath extends ActorResolveMappingSource {
  public readonly referenceFormulation = RML_REFERENCE_FORMULATION_JSONPATH;
  private readonly mappingSourceResolver = new MappingSourceResolverJsonPath();

  public constructor(args: IActorResolveMappingSourceArgs) {
    super(args);
  }

  public async run(_action: IActionResolveMappingSource): Promise<IActorResolveMappingSourceOutput> {
    return { mappingSourceResolver: this.mappingSourceResolver };
  }
}
