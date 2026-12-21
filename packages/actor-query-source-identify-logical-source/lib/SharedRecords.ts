import type { IMappingSourceRecords, MappingReferencedValues } from '@comunica/bus-resolve-mapping-source';
import { KeysInitQuery } from '@comunica/context-entries';
import type { IActionContext } from '@comunica/types';
import { Algebra, algebraUtils } from '@comunica/utils-algebra';
import type { MappingSource } from '@comunica/utils-mapping';
import { getMappingSources, holdsExpression, readsSameRecords } from '@comunica/utils-mapping';
import { wrap } from 'asynciterator';
import { SharedIterator } from './SharedIterator';

/**
 * Reads the records of a logical source with the values of the given references.
 */
export type RecordsReader = (references: string[]) => Promise<IMappingSourceRecords>;

/**
 * One read of the records of a logical source.
 */
interface ISharedRead {
  /**
   * The SOURCE operation that started the read.
   */
  mappingSource: MappingSource;
  /**
   * The references of which the read gives the values.
   */
  references: ReadonlySet<string>;
  recordCount: Promise<IMappingSourceRecords['recordCount']>;
  referencedValues: SharedIterator<MappingReferencedValues>;
}

/**
 * Reads the records of a logical source once for all SOURCE operations of a query.
 */
export class SharedRecords {
  /**
   * The reads per query execution, as the data can change after it.
   */
  private readonly sharedReadsPerQuery = new WeakMap<object, ISharedRead[]>();

  /**
   * Get the records of a SOURCE operation, which are only read if no other operation of the query did.
   * @param mappingSource The SOURCE operation.
   * @param context The query context, with the optimized query.
   * @param readRecords Reads the records of the operation.
   * @return The records, with at least the values of the references of the operation.
   */
  public async getRecords(
    mappingSource: MappingSource,
    context: IActionContext,
    readRecords: RecordsReader,
  ): Promise<IMappingSourceRecords> {
    const queryExecution = context.getSafe(KeysInitQuery.queryExecutionScope);
    const sharedReads = this.sharedReadsPerQuery.get(queryExecution) ?? [];
    this.sharedReadsPerQuery.set(queryExecution, sharedReads);

    let sharedRead = sharedReads.find(candidate => candidate.referencedValues.acceptsReaders() &&
      readsSameRecords(candidate.mappingSource, mappingSource) &&
      mappingSource.references.every(({ reference }) => candidate.references.has(reference)));
    if (!sharedRead) {
      sharedRead = startSharedRead(mappingSource, context.getSafe(KeysInitQuery.query), readRecords);
      sharedReads.push(sharedRead);
    }
    // The reader is created before waiting for the data, as the read may not accept it anymore afterwards
    const referencedValues = sharedRead.referencedValues.createReader();
    return { referencedValues, recordCount: await sharedRead.recordCount };
  }
}

/**
 * Start reading the records of a SOURCE operation, for all operations of the query that read the same ones.
 * @param mappingSource The SOURCE operation.
 * @param query The optimized query.
 * @param readRecords Reads the records of the operation.
 * @return The read, which keeps its records if the query can evaluate more operations on them than it plans.
 */
function startSharedRead(
  mappingSource: MappingSource,
  query: Algebra.Operation,
  readRecords: RecordsReader,
): ISharedRead {
  const plannedSources = getMappingSources(query).filter(planned => readsSameRecords(planned, mappingSource));
  const references = new Set([ mappingSource, ...plannedSources ]
    .flatMap(source => source.references.map(({ reference }) => reference)));
  const records = readRecords([ ...references ]);
  return {
    mappingSource,
    references,
    recordCount: records.then(({ recordCount }) => recordCount),
    referencedValues: new SharedIterator(
      wrap(records.then(({ referencedValues }) => referencedValues)),
      isReadRepeatedly(mappingSource, query) ? Number.POSITIVE_INFINITY : plannedSources.length,
    ),
  };
}

/**
 * Check if a query can read the records of a SOURCE operation more often than it plans.
 * @param mappingSource The SOURCE operation.
 * @param query The optimized query.
 * @return If the query has a property path, which creates operations while it is evaluated, or an EXISTS that reads the
 *   records, which is evaluated for each solution.
 */
function isReadRepeatedly(mappingSource: MappingSource, query: Algebra.Operation): boolean {
  return algebraUtils.hasOperationType(query, [ Algebra.Types.PATH ]) ||
    holdsExpression(<Parameters<typeof holdsExpression>[0]> query, expression =>
      expression.subType === Algebra.ExpressionTypes.EXISTENCE &&
      getMappingSources(expression.input).some(planned => readsSameRecords(planned, mappingSource)));
}
