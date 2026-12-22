import type { IMappingSourceRecords, MappingReferencedValues } from '@comunica/bus-resolve-mapping-source';
import { KeysInitQuery } from '@comunica/context-entries';
import type { IActionContext } from '@comunica/types';
import { Algebra, algebraUtils } from '@comunica/utils-algebra';
import type { MappingSource } from '@comunica/utils-mapping';
import {
  getMappingSources,
  getOperationView,
  holdsExpression,
  isMappingSource,
  readsSameRecords,
} from '@comunica/utils-mapping';
import { wrap } from 'asynciterator';
import { SharedIterator } from './SharedIterator';

/**
 * Reads the records of a logical source with the values of the given references.
 */
export type RecordsReader = (references: string[]) => Promise<IMappingSourceRecords>;

/**
 * The number of records that a branch of a union can be ahead of another one, which are all kept in memory.
 */
const MAX_LEAD_IN_UNION = 1_000;

/**
 * The operations that read all their inputs while their output is read, so that no input waits for another one.
 */
const STREAMING_OPERATIONS: ReadonlySet<string> = new Set([
  Algebra.Types.CONSTRUCT,
  Algebra.Types.DISTINCT,
  Algebra.Types.EXTEND,
  Algebra.Types.FILTER,
  Algebra.Types.PROJECT,
  Algebra.Types.REDUCED,
  Algebra.Types.SLICE,
  Algebra.Types.UNION,
]);

/**
 * One read of the records of a logical source.
 */
interface ISharedRead {
  /**
   * The query for which the records are read, which is not the optimized one for a read during its optimization.
   */
  query: Algebra.BaseOperation;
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

    const query = context.getSafe(KeysInitQuery.query);
    let sharedRead = sharedReads.find(candidate => candidate.query === query &&
      candidate.referencedValues.acceptsReaders() &&
      readsSameRecords(candidate.mappingSource, mappingSource) &&
      mappingSource.references.every(({ reference }) => candidate.references.has(reference)));
    if (!sharedRead) {
      sharedRead = startSharedRead(mappingSource, query, readRecords);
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
  const readsRecords = (source: MappingSource): boolean => readsSameRecords(source, mappingSource);
  const plannedSources = getMappingSources(query).filter(readsRecords);
  const isRepeated = isReadRepeatedly(mappingSource, query);
  const isReadSideBySide = !isRepeated &&
    getSourcesOfUnions(query).filter(readsRecords).length === plannedSources.length;
  const references = new Set([ mappingSource, ...plannedSources ]
    .flatMap(source => source.references.map(({ reference }) => reference)));
  const records = readRecords([ ...references ]);
  return {
    query,
    mappingSource,
    references,
    recordCount: records.then(({ recordCount }) => recordCount),
    referencedValues: new SharedIterator(
      wrap(records.then(({ referencedValues }) => referencedValues)),
      // An operation that is not planned is the only reader
      isRepeated ? Number.POSITIVE_INFINITY : Math.max(1, plannedSources.length),
      isReadSideBySide ? MAX_LEAD_IN_UNION : Number.POSITIVE_INFINITY,
    ),
  };
}

/**
 * Get the SOURCE operations that only unions combine, which are all read while the result of the query is read.
 * @param operation An operation.
 * @return The SOURCE operations, without those below an operation that can read one input in full before another one.
 */
function getSourcesOfUnions(operation: Algebra.Operation): MappingSource[] {
  if (isMappingSource(operation)) {
    return [ operation ];
  }
  return STREAMING_OPERATIONS.has(operation.type) ?
    algebraUtils.getSubOperations(operation).flatMap(getSourcesOfUnions) :
      [];
}

/**
 * Check if a query has a property path over a view, whose steps are only unfolded while the path is evaluated.
 * @param query The optimized query.
 * @return If a step of a path is assigned to a view.
 */
function unfoldsPathSteps(query: Algebra.Operation): boolean {
  let unfoldsStep = false;
  const visitStep = { visitor: (step: Algebra.Operation): void => {
    unfoldsStep ||= getOperationView(step) !== undefined;
  } };
  algebraUtils.visitOperation(query, { [Algebra.Types.LINK]: visitStep, [Algebra.Types.NPS]: visitStep });
  return unfoldsStep;
}

/**
 * Check if a query can read the records of a SOURCE operation more often than it plans.
 * @param mappingSource The SOURCE operation.
 * @param query The optimized query.
 * @return If the query creates operations for a property path while it is evaluated, or has an EXISTS that reads the
 *   records, which is evaluated for each solution.
 */
function isReadRepeatedly(mappingSource: MappingSource, query: Algebra.Operation): boolean {
  return unfoldsPathSteps(query) ||
    holdsExpression(<Parameters<typeof holdsExpression>[0]> query, expression =>
      expression.subType === Algebra.ExpressionTypes.EXISTENCE &&
      getMappingSources(expression.input).some(planned => readsSameRecords(planned, mappingSource)));
}
