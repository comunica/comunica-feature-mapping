import type { AsyncIterator } from 'asynciterator';
import type { MappingReferencedValues } from './ActorResolveMappingSource';

/**
 * Map each record to its referenced values, ending the stream with the error of a record that they can not be read of.
 * @param records The records, such as the parsed values of the data.
 * @param getReferencedValues Gives the referenced values of a record, or throws an error.
 * @return The referenced values of each record.
 */
export function mapReferencedValues<T>(
  records: AsyncIterator<T>,
  getReferencedValues: (record: T) => MappingReferencedValues,
): AsyncIterator<MappingReferencedValues> {
  // The iterator does not catch errors of its map function
  const referencedValues = records.map<MappingReferencedValues>((record) => {
    try {
      return getReferencedValues(record);
    } catch (error: unknown) {
      referencedValues.destroy(<Error> error);
      return null;
    }
  });
  return referencedValues;
}
