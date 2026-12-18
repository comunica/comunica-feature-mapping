import type {
  IActionOptimizeQueryOperation,
  IActorOptimizeQueryOperationArgs,
  IActorOptimizeQueryOperationOutput,
} from '@comunica/bus-optimize-query-operation';
import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import type { MediatorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import type { IActorTest, TestResult } from '@comunica/core';
import { failTest, passTestVoid } from '@comunica/core';
import type { IActionContext, IQuerySourceWrapper } from '@comunica/types';
import type { MappingSource } from '@comunica/utils-mapping';
import {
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
    mapMappingSources(action.operation, (mappingSource) => {
      if (!getOperationSource(mappingSource) && indexOfLogicalSource(mappingSource) < 0) {
        logicalSources.push(mappingSource);
      }
      return mappingSource;
    });
    const querySources = await Promise.all(logicalSources
      .map(logicalSource => this.identifyLogicalSource(logicalSource, action.context)));

    return {
      operation: mapMappingSources(action.operation, mappingSource => getOperationSource(mappingSource) ?
        mappingSource :
        assignOperationSource(mappingSource, querySources[indexOfLogicalSource(mappingSource)])),
      context: action.context,
    };
  }

  /**
   * Identify the logical source of a SOURCE operation.
   * @param mappingSource The SOURCE operation.
   * @param context The context to identify it in.
   * @return The query source.
   */
  protected async identifyLogicalSource(
    mappingSource: MappingSource,
    context: IActionContext,
  ): Promise<IQuerySourceWrapper> {
    const { querySource } = await this.mediatorQuerySourceIdentify.mediate({
      querySourceUnidentified: getQuerySourceUnidentifiedLogicalSource(mappingSource),
      context,
    });
    return querySource;
  }
}

export interface IActorOptimizeQueryOperationAssignLogicalSourcesArgs extends IActorOptimizeQueryOperationArgs {
  /**
   * The mediator to identify logical sources with.
   */
  mediatorQuerySourceIdentify: MediatorQuerySourceIdentify;
}
