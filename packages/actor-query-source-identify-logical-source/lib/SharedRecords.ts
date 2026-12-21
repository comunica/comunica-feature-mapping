import type { IMappingSourceRecords, MappingReferencedValues } from '@comunica/bus-resolve-mapping-source';
import { KeysInitQuery } from '@comunica/context-entries';
import type { IActionContext } from '@comunica/types';
import { Algebra, algebraUtils } from '@comunica/utils-algebra';
import type { MappingSource } from '@comunica/utils-mapping';
import { getMappingSources, readsSameRecords } from '@comunica/utils-mapping';
import { wrap } from 'asynciterator';
import { SharedIterator } from './SharedIterator';

/**
 * The records of one read of a logical source.
 */
interface ISharedRead {
  mappingSource: MappingSource;
  references: ReadonlySet<string>;
  records: Promise<IMappingSourceRecords>;
  referencedValues: SharedIterator<MappingReferencedValues>;
}

/**
 * Reads the records of a logical source once for all SOURCE operations of a query.
 */
export class SharedRecords {
  /**
   * The reads per query execution, as the data can change after it.
   */
  private readonly readsPerQuery = new WeakMap<object, ISharedRead[]>();

  /**
   * Get the records of a SOURCE operation, which are only read if no other operation of the query did.
   * @param mappingSource The SOURCE operation.
   * @param context The query context, with the optimized query.
   * @param readRecords Reads the records of the operation, with the values of the given references.
   * @return The records, with at least the values of the references of the operation.
   */
  public async getRecords(
    mappingSource: MappingSource,
    context: IActionContext,
    readRecords: (references: string[]) => Promise<IMappingSourceRecords>,
  ): Promise<IMappingSourceRecords> {
    const queryExecution = context.getSafe(KeysInitQuery.queryExecutionScope);
    const reads = this.readsPerQuery.get(queryExecution) ?? [];
    this.readsPerQuery.set(queryExecution, reads);

    for (const read of reads) {
      if (readsSameRecords(read.mappingSource, mappingSource) &&
        mappingSource.references.every(({ reference }) => read.references.has(reference))) {
        const referencedValues = read.referencedValues.createReader();
        if (referencedValues) {
          return { ...await read.records, referencedValues };
        }
      }
    }

    const query = context.getSafe(KeysInitQuery.query);
    const plannedReaders = getMappingSources(query).filter(planned => readsSameRecords(planned, mappingSource));
    const references = new Set([ mappingSource, ...plannedReaders ]
      .flatMap(reader => reader.references.map(({ reference }) => reference)));
    const records = readRecords([ ...references ]);
    const referencedValues = new SharedIterator(
      wrap(records.then(({ referencedValues: values }) => values)),
      evaluatesOperationsOnce(query) ? plannedReaders.length : Number.POSITIVE_INFINITY,
    );
    reads.push({ mappingSource, references, records, referencedValues });
    const reader = referencedValues.createReader()!;
    return { ...await records, referencedValues: reader };
  }
}

/**
 * Check if each SOURCE operation that a query evaluates is in its plan, and is evaluated once.
 * @param query The optimized query.
 * @return False for a query with a property path, which creates operations while it is evaluated, or with an EXISTS,
 *   which is evaluated for each solution.
 */
function evaluatesOperationsOnce(query: Algebra.Operation): boolean {
  let evaluatedOnce = true;
  const stop = { preVisitor: () => {
    evaluatedOnce = false;
    return { shortcut: true };
  } };
  algebraUtils.visitOperationSub(
    query,
    { [Algebra.Types.PATH]: stop },
    { [Algebra.Types.EXPRESSION]: { [Algebra.ExpressionTypes.EXISTENCE]: stop }},
  );
  return evaluatedOnce;
}
