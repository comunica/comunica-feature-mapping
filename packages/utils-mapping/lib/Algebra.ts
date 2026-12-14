import type { FragmentSelectorShape, IActionContext } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { algebraUtils } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';
import type { MappingSource as MappingSourceBase } from '@traqula/algebra-rml-alpha';
import { TypesMapping } from '@traqula/algebra-rml-alpha';

// The SPARQL algebra of mappings is that of the RML algebra package, as that of Comunica is that of Traqula
export {
  createConjunctiveFilter,
  MappingAlgebraFactory,
  RmlAlgebra,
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
 * The selector shape of the query sources that evaluate SOURCE operations, which are the logical sources.
 * Selector shapes are typed for the operations of SPARQL, but they match any operation type.
 */
export const MAPPING_SOURCE_SELECTOR_SHAPE: FragmentSelectorShape = {
  type: 'operation',
  operation: { operationType: 'type', type: <Algebra.Types> <string> TypesMapping.MAPPING_SOURCE },
};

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
 * Replace the SOURCE operations within an operation.
 * @param operation An operation.
 * @param transform Gives the operation to replace a SOURCE operation with, from a copy of it and the operation itself.
 * @return A copy of the operation with the replaced SOURCE operations.
 */
export function mapMappingSources<T extends Algebra.Operation>(
  operation: T,
  transform: (mappingSource: MappingSource, original: MappingSource) => Algebra.Operation,
): T {
  return <T> algebraUtils.transformer.transformObject(
    operation,
    (copy: object, original: object) => isMappingSource(copy) ? transform(copy, <MappingSource> original) : copy,
    // Terms hold no operations, and are kept as they are
    original => 'termType' in original ? { continue: false, copy: false } : {},
  );
}
