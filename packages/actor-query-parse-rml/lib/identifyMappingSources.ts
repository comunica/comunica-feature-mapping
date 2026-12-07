import type { MediatorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import type { IActionContext, IQuerySourceWrapper } from '@comunica/types';
import { algebraUtils } from '@comunica/utils-algebra';
import type { Algebra } from '@comunica/utils-algebra';
import type { IQuerySourceUnidentifiedLogicalSource, MappingSource } from '@comunica/utils-mapping';
import { QUERY_SOURCE_TYPE_LOGICAL_SOURCE, TypesMapping } from '@comunica/utils-mapping';
import { assignOperationSource } from '@comunica/utils-query-operation';
import { getLogicalSourceKey } from './readRdf';

/**
 * Gives the context to read a logical source with, if it needs one, by the URL or path of its data.
 */
export type LogicalSourceContextGetter = (sourceUrl: string) => IActionContext | undefined;

/**
 * Identify the logical sources of the SOURCE operations of constructs, once per reference formulation and source,
 * and assign each operation to its query source, which Comunica reads from the metadata of an operation.
 * @param constructs The constructs of a mapping.
 * @param mediatorQuerySourceIdentify The mediator to identify the logical sources with.
 * @param context The context to identify the logical sources with.
 * @param getLogicalSourceContext Gives the context to read a logical source with, if it needs one.
 * @return The constructs, with their SOURCE operations assigned.
 */
export async function identifyMappingSources(
  constructs: Algebra.Construct[],
  mediatorQuerySourceIdentify: MediatorQuerySourceIdentify,
  context: IActionContext,
  getLogicalSourceContext?: LogicalSourceContextGetter,
): Promise<Algebra.Construct[]> {
  const querySourcesUnidentified = new Map<string, IQuerySourceUnidentifiedLogicalSource>();
  for (const construct of constructs) {
    algebraUtils.transformer.visitObject(construct, (object) => {
      if (isMappingSource(object)) {
        querySourcesUnidentified.set(getLogicalSourceKey(object), {
          type: QUERY_SOURCE_TYPE_LOGICAL_SOURCE,
          value: object.sourceUrl,
          referenceFormulation: object.referenceFormulation,
          context: getLogicalSourceContext?.(object.sourceUrl),
        });
      }
    }, original => ({ continue: !isTerm(original) }));
  }
  const querySources = new Map(await Promise.all([ ...querySourcesUnidentified ]
    .map(async([ key, querySourceUnidentified ]): Promise<[string, IQuerySourceWrapper]> =>
      [ key, (await mediatorQuerySourceIdentify.mediate({ querySourceUnidentified, context })).querySource ])));
  return constructs.map(construct => <Algebra.Construct> algebraUtils.transformer.transformObject(
    construct,
    copy => isMappingSource(copy) ? assignOperationSource(copy, querySources.get(getLogicalSourceKey(copy))!) : copy,
    // Terms are kept as they are
    original => isTerm(original) ? { continue: false, copy: false } : {},
  ));
}

/**
 * Check if an object within an operation is an RDF term, which holds no operations.
 * @param object The object.
 * @return If it has a term type.
 */
function isTerm(object: object): boolean {
  return 'termType' in object;
}

/**
 * Check if an object within an operation is a SOURCE operation.
 * @param object The object.
 * @return If it has the type of SOURCE operations.
 */
function isMappingSource(object: object): object is MappingSource {
  return 'type' in object && object.type === TypesMapping.MAPPING_SOURCE;
}
