import type { IActionContext } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { algebraUtils } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';
import type { MappingSource as MappingSourceBase } from '@traqula/algebra-rml-alpha';
import { isSameLogicalSource, TypesMapping } from '@traqula/algebra-rml-alpha';

// The SPARQL algebra of mappings is that of the RML algebra package, as that of Comunica is that of Traqula
export {
  createConjunctiveFilter,
  MappingAlgebraFactory,
  TypesMapping,
  WELL_FORMED_LANGUAGE_TAG,
} from '@traqula/algebra-rml-alpha';
export type { MappingSourceReference } from '@traqula/algebra-rml-alpha';

/**
 * The SOURCE operation of the RML algebra package, with the metadata that Comunica gives it.
 */
export interface MappingSourceUnopened extends MappingSourceBase {
  metadata?: Record<string, unknown> & {
    /**
     * The context to read the logical source with, if it needs one of its own, such as that of the mapping that names
     * it. It is in the metadata, which a transformation of the operation keeps as it is, like its query source.
     */
    sourceContext?: IActionContext;
  };
}

/**
 * The SOURCE operation as a Comunica operation, opened as Comunica opens the operations of the SPARQL algebra.
 * It names its logical source, and the query source identified for that logical source evaluates it.
 */
export type MappingSource = Algebra.Opened<MappingSourceUnopened>;

/**
 * Check if an object within an operation is a SOURCE operation.
 * @param object An object within an operation.
 * @return If it has the type of SOURCE operations.
 */
export function isMappingSource(object: object): object is MappingSource {
  return 'type' in object && object.type === TypesMapping.MAPPING_SOURCE;
}

/**
 * Get the variables that a SOURCE operation binds, in every solution.
 * @param mappingSource The SOURCE operation.
 * @return The variables of its references, and its record variable.
 */
export function getMappingSourceVariables(mappingSource: MappingSourceBase): RDF.Variable[] {
  const { references, recordVariable } = mappingSource;
  return [ ...references.map(({ variable }) => variable), ...recordVariable ? [ recordVariable ] : [] ];
}

/**
 * Check if two SOURCE operations read the same records.
 * @param mappingSource A SOURCE operation.
 * @param other Another SOURCE operation.
 * @return If they have the same logical source and the same context to read it with.
 */
export function readsSameRecords(mappingSource: MappingSource, other: MappingSource): boolean {
  return isSameLogicalSource(mappingSource, other) &&
    haveSameEntries(mappingSource.metadata?.sourceContext, other.metadata?.sourceContext);
}

/**
 * Check if two contexts hold the same values, which are compared by identity, as they can be credentials or functions.
 * @param context A context, if any.
 * @param other Another context, if any.
 * @return If they have the same keys with the same values, or if there is neither.
 */
function haveSameEntries(context?: IActionContext, other?: IActionContext): boolean {
  if (!context || !other) {
    return context === other;
  }
  const keys = context.keys();
  return keys.length === other.keys().length &&
    keys.every(key => other.has(key) && other.get(key) === context.get(key));
}

/**
 * Replace the SOURCE operations within an operation.
 * @param operation An operation.
 * @param transform Gives the operation to replace a SOURCE operation with.
 * @return A copy of the operation with the replaced SOURCE operations.
 */
export function mapMappingSources<T extends Algebra.Operation>(
  operation: T,
  transform: (mappingSource: MappingSource) => Algebra.Operation,
): T {
  return <T> algebraUtils.transformer.transformObject(
    operation,
    copy => isMappingSource(copy) ? transform(copy) : copy,
    // Terms hold no operations, and are kept as they are
    original => 'termType' in original ? { continue: false, copy: false } : {},
  );
}
