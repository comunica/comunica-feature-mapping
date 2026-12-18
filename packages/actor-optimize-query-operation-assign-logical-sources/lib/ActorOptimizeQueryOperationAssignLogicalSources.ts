import type {
  IActionOptimizeQueryOperation,
  IActorOptimizeQueryOperationArgs,
  IActorOptimizeQueryOperationOutput,
} from '@comunica/bus-optimize-query-operation';
import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import type { MediatorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import type { IActorTest, TestResult } from '@comunica/core';
import { failTest, passTestVoid } from '@comunica/core';
import type { MappingSource } from '@comunica/utils-mapping';
import {
  forEachMappingSource,
  getQuerySourceUnidentifiedLogicalSource,
  KeysMapping,
  mapMappingSources,
  readsSameRecords,
} from '@comunica/utils-mapping';
import { assignOperationSource, getOperationSource } from '@comunica/utils-query-operation';

/**
 * A comunica Assign Logical Sources Optimize Query Operation Actor.
 * It identifies the logical source of every SOURCE operation without query source, and assigns it, so that operations
 * around it can be grouped into it. SOURCE operations that read the same records share their query source.
 */
export class ActorOptimizeQueryOperationAssignLogicalSources extends ActorOptimizeQueryOperation {
  public readonly mediatorQuerySourceIdentify: MediatorQuerySourceIdentify;

  public constructor(args: IActorOptimizeQueryOperationAssignLogicalSourcesArgs) {
    super(args);
    this.mediatorQuerySourceIdentify = args.mediatorQuerySourceIdentify;
  }

  public async test(action: IActionOptimizeQueryOperation): Promise<TestResult<IActorTest>> {
    // Query sources of view definitions would differ per view once unfolded, which keeps their joins from merging
    if (action.context.get(KeysMapping.viewDefinitions)) {
      return failTest(`${this.name} does not assign query sources in view definitions`);
    }
    return passTestVoid();
  }

  public async run(action: IActionOptimizeQueryOperation): Promise<IActorOptimizeQueryOperationOutput> {
    // The logical sources are collected first, as identifying them is asynchronous
    const logicalSources: MappingSource[] = [];
    const indexOfLogicalSource = (mappingSource: MappingSource): number =>
      logicalSources.findIndex(logicalSource => readsSameRecords(logicalSource, mappingSource));
    forEachMappingSource(action.operation, (mappingSource) => {
      if (!getOperationSource(mappingSource) && indexOfLogicalSource(mappingSource) < 0) {
        logicalSources.push(mappingSource);
      }
    });
    const querySources = await Promise.all(logicalSources.map(async logicalSource =>
      (await this.mediatorQuerySourceIdentify.mediate({
        querySourceUnidentified: getQuerySourceUnidentifiedLogicalSource(logicalSource),
        context: action.context,
      })).querySource));

    return {
      operation: mapMappingSources(action.operation, mappingSource => getOperationSource(mappingSource) ?
        mappingSource :
        assignOperationSource(mappingSource, querySources[indexOfLogicalSource(mappingSource)])),
      context: action.context,
    };
  }
}

export interface IActorOptimizeQueryOperationAssignLogicalSourcesArgs extends IActorOptimizeQueryOperationArgs {
  /**
   * The mediator to identify logical sources with.
   */
  mediatorQuerySourceIdentify: MediatorQuerySourceIdentify;
}
