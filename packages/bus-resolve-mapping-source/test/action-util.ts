import { RmlAlgebra } from '@comunica/utils-mapping';
import type { IActionResolveMappingSource, IMappingSourceData } from '../lib';

// The helpers of the tests of the actors on this bus that read documents.

/**
 * Create the action of a document with the given data.
 * @param action The action, with the data and its size instead of the source.
 * @param action.data The data of the document.
 * @param action.dataSize The size of the data, if it is known.
 * @return The action, with the data as that of a document.
 */
export function documentAction(
  { data, dataSize, ...action }: Omit<IActionResolveMappingSource, 'sourceType' | 'sourceUrl' | 'fetchData'> &
    IMappingSourceData,
): IActionResolveMappingSource {
  return {
    ...action,
    sourceType: RmlAlgebra.SourceTypes.DOCUMENT,
    sourceUrl: 'data',
    fetchData: async() => ({ data, dataSize }),
  };
}
