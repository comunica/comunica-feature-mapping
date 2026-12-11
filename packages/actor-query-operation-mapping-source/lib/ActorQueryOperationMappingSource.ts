import type { IActorQueryOperationTypedMediatedArgs } from '@comunica/bus-query-operation';
import { ActorQueryOperationTypedMediated } from '@comunica/bus-query-operation';
import type { MediatorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import type { IActorTest, TestResult } from '@comunica/core';
import { failTest, passTestVoid } from '@comunica/core';
import type { IActionContext, IQueryOperationResult } from '@comunica/types';
import type { IQuerySourceUnidentifiedLogicalSource, MappingSource } from '@comunica/utils-mapping';
import { QUERY_SOURCE_TYPE_LOGICAL_SOURCE, TypesMapping } from '@comunica/utils-mapping';
import { assignOperationSource, getOperationSource } from '@comunica/utils-query-operation';

/**
 * A comunica Mapping Source Query Operation Actor.
 * It evaluates a SOURCE operation that only names its logical source: it has that logical source identified as a
 * query source, and has the operation evaluated on it.
 */
export class ActorQueryOperationMappingSource extends ActorQueryOperationTypedMediated<MappingSource> {
  public readonly mediatorQuerySourceIdentify: MediatorQuerySourceIdentify;

  public constructor(args: IActorQueryOperationMappingSourceArgs) {
    super(args, TypesMapping.MAPPING_SOURCE);
    this.mediatorQuerySourceIdentify = args.mediatorQuerySourceIdentify;
  }

  public async testOperation(operation: MappingSource): Promise<TestResult<IActorTest>> {
    // An operation with a query source is evaluated on that source
    if (getOperationSource(operation)) {
      return failTest(`${this.name} requires a SOURCE operation without query source.`);
    }
    return passTestVoid();
  }

  public async runOperation(operation: MappingSource, context: IActionContext): Promise<IQueryOperationResult> {
    const querySourceUnidentified: IQuerySourceUnidentifiedLogicalSource = {
      type: QUERY_SOURCE_TYPE_LOGICAL_SOURCE,
      sourceType: operation.sourceType,
      value: operation.sourceUrl,
      referenceFormulation: operation.referenceFormulation,
      context: operation.metadata?.sourceContext,
    };
    const { querySource } = await this.mediatorQuerySourceIdentify.mediate({ querySourceUnidentified, context });
    return this.mediatorQueryOperation.mediate({ operation: assignOperationSource(operation, querySource), context });
  }
}

export interface IActorQueryOperationMappingSourceArgs extends IActorQueryOperationTypedMediatedArgs {
  /**
   * The mediator to identify the logical source of a SOURCE operation with.
   */
  mediatorQuerySourceIdentify: MediatorQuerySourceIdentify;
}
