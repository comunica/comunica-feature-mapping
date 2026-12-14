import type { MediatorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import type { IActionContext, IQuerySource, IQuerySourceWrapper } from '@comunica/types';
import type { MappingSource } from './Algebra';
import { getUnidentifiedLogicalSource } from './QuerySourceUnidentifiedLogicalSource';

/**
 * The query source of a logical source, which evaluates the SOURCE operations that read it.
 */
export interface IQuerySourceLogicalSource extends IQuerySource {
  /**
   * The IRI of the language that the iterator and references of the logical source are written in.
   */
  referenceFormulation: string;
}

/**
 * Check if a query source is that of a logical source.
 * @param querySource A query source.
 * @return If it has the reference formulation of a logical source.
 */
export function isQuerySourceLogicalSource(querySource: IQuerySource): querySource is IQuerySourceLogicalSource {
  return 'referenceFormulation' in querySource && typeof querySource.referenceFormulation === 'string';
}

/**
 * Identify the query source of the logical source that a SOURCE operation reads.
 * @param mediatorQuerySourceIdentify The mediator to identify query sources with.
 * @param mappingSource The SOURCE operation.
 * @param context The query context.
 * @return The query source of the logical source.
 * @throws Error if no actor supports the logical source, which actors of other sources accept by its URL alone.
 */
export async function identifyLogicalSource(
  mediatorQuerySourceIdentify: MediatorQuerySourceIdentify,
  mappingSource: MappingSource,
  context: IActionContext,
): Promise<IQuerySourceWrapper> {
  const querySourceUnidentified = getUnidentifiedLogicalSource(mappingSource);
  const { querySource } = await mediatorQuerySourceIdentify.mediate({ querySourceUnidentified, context });
  // The hypermedia actor identifies any URL, without reading it yet
  if (!isQuerySourceLogicalSource(querySource.source)) {
    const { value, sourceType, referenceFormulation } = querySourceUnidentified;
    throw new Error(`No configured actor supports source type ${sourceType} with reference formulation ${
      referenceFormulation}, of the logical source ${value}`);
  }
  return querySource;
}
