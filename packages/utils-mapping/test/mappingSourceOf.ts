import type { IMappingReferenceFacts } from '@comunica/bus-resolve-mapping-source';
import type { MappingSource, MappingSourceReference } from '../lib';
import { DF, MappingAlgebraFactory } from '../lib';

const MAF = new MappingAlgebraFactory(DF);

/**
 * Create a SOURCE operation whose references carry the same facts.
 * @param referenceFormulation The reference formulation of its logical source.
 * @param references The references.
 * @param facts What the reference formulation declares about each reference.
 * @return The SOURCE operation.
 */
export function mappingSourceOf(
  referenceFormulation: string,
  references: MappingSourceReference[],
  facts: IMappingReferenceFacts,
): MappingSource {
  const logicalSource = { sourceUrl: 'people.csv', referenceFormulation };
  const mappingSource = <MappingSource> MAF.createMappingSource(logicalSource, references);
  const referenceFacts = Object.fromEntries(references.map(({ reference }) => [ reference, facts ]));
  return { ...mappingSource, metadata: { ...mappingSource.metadata, referenceFacts }};
}
