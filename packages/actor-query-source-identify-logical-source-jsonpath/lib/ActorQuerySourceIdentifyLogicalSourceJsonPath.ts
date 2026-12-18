import type { IActorQuerySourceIdentifyLogicalSourceArgs } from '@comunica/actor-abstract-logical-source';
import { ActorQuerySourceIdentifyLogicalSource } from '@comunica/actor-abstract-logical-source';
import { RML_REFERENCE_FORMULATION_JSONPATH } from '@comunica/utils-mapping';
import { QuerySourceLogicalSourceJsonPath } from './QuerySourceLogicalSourceJsonPath';

/**
 * A comunica Query Source Identify actor for logical sources of JSON data, queried with JSONPath.
 */
export class ActorQuerySourceIdentifyLogicalSourceJsonPath extends ActorQuerySourceIdentifyLogicalSource {
  public readonly referenceFormulation = RML_REFERENCE_FORMULATION_JSONPATH;

  public constructor(args: IActorQuerySourceIdentifyLogicalSourceArgs) {
    super(args);
  }

  protected createQuerySource(sourceUrl: string): QuerySourceLogicalSourceJsonPath {
    return new QuerySourceLogicalSourceJsonPath(sourceUrl, this);
  }
}
