import type { IMappingReferenceFacts } from '@comunica/bus-resolve-mapping-source';
import type { MappingSource } from '@comunica/utils-mapping';

/**
 * Gives what the reference formulation of a SOURCE operation declares about one of its references.
 * The resolver of the reference formulation owns these facts, so no rewrite names a reference formulation.
 */
export type ReferenceDescriber = (mappingSource: MappingSource, reference: string) => IMappingReferenceFacts;
