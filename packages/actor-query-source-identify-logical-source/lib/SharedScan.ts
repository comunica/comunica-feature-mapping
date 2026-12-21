import type { IMappingSourceRecordReader, MappingReferencedValues } from '@comunica/bus-resolve-mapping-source';
import type { Bindings } from '@comunica/types';
import type { MappingSource } from '@comunica/utils-mapping';
import { readsSameRecords } from '@comunica/utils-mapping';
import { AsyncIterator } from 'asynciterator';

/**
 * An operation that reads a shared scan.
 */
export interface ISharedScanReader {
  /**
   * Called when the next record may be there, or when there will be none.
   */
  wake: () => void;
}

/**
 * One scan of a logical source, that every SOURCE operation over the same records within a query reads from.
 *
 * No reader ever waits for another reader: the fastest one drives the scan, and the records stay for the others.
 * Waiting would deadlock, as a hash join reads its build side in full before it asks for a record of its probe side.
 */
export class SharedScan {
  private readonly records: unknown[] = [];
  private readonly readers = new Set<ISharedScanReader>();
  private source?: AsyncIterator<unknown>;
  private error?: Error;
  private ended = false;
  /**
   * The references of all readers that joined before the scan started, which are the only ones it keeps.
   */
  private readonly references = new Set<string>();

  /**
   * @param mappingSource The operation that started the scan, which determines its records.
   * @param opened The data of the scan, which is fetched once.
   */
  public constructor(
    public readonly mappingSource: MappingSource,
    public readonly opened: Promise<IMappingSourceRecordReader>,
  ) {}

  /**
   * Add a reader, before anything asynchronous happens, so that no other reader can release the scan meanwhile.
   * @param reader The identity of the reader.
   * @param references The references it reads.
   * @return If the scan can serve the reader from its first record.
   */
  public join(reader: ISharedScanReader, references: string[]): boolean {
    if (this.isReleased || (this.source && references.some(reference => !this.references.has(reference)))) {
      return false;
    }
    this.readers.add(reader);
    for (const reference of references) {
      this.references.add(reference);
    }
    return true;
  }

  /**
   * If every reader left before the last record was read, so that the data is closed.
   */
  public isReleased = false;

  /**
   * Remove a reader. The last one closes the data if it was not read in full, as nobody else will.
   * @param reader The identity of the reader.
   */
  public leave(reader: ISharedScanReader): void {
    this.readers.delete(reader);
    if (this.readers.size === 0 && !this.ended) {
      this.isReleased = true;
      this.opened.then(opened => this.source ? this.source.destroy() : opened.close(), () => {
        // The readers got this error already
      });
    }
  }

  /**
   * Get a record, reading it from the data if no reader did before.
   * @param position The position of the record.
   * @param opened The opened data.
   * @return The record, 'pending' if it is not there yet, or 'end' if there are no more records.
   * @throws Error if the data can not be read up to this record, also for readers that come after the failure.
   */
  public readAt(position: number, opened: IMappingSourceRecordReader): { record: unknown } | 'pending' | 'end' {
    if (position < this.records.length) {
      return { record: this.records[position] };
    }
    if (this.error) {
      throw this.error;
    }
    if (this.ended) {
      return 'end';
    }
    if (!this.source) {
      this.source = opened.start([ ...this.references ]);
      this.source.on('readable', () => this.notify());
      this.source.on('end', () => {
        this.ended = true;
        this.notify();
      });
      this.source.on('error', (error: Error) => {
        this.error = error;
        this.notify();
      });
    }
    const record = this.source.read();
    if (record === null) {
      // The end and an error are events, which wake the readers
      return 'pending';
    }
    this.records.push(record);
    return { record };
  }

  private notify(): void {
    for (const reader of this.readers) {
      reader.wake();
    }
  }
}

/**
 * The bindings of one SOURCE operation over a shared scan.
 */
export class SharedScanBindings extends AsyncIterator<Bindings> {
  private position = 0;
  private bindings: Bindings[] = [];
  private bindingsIndex = 0;

  public constructor(
    private readonly scan: SharedScan,
    private readonly reader: ISharedScanReader,
    private readonly opened: IMappingSourceRecordReader,
    private readonly evaluate: (record: unknown) => MappingReferencedValues,
    private readonly finish: () => void,
    private readonly toBindings: (values: MappingReferencedValues, position: number) => Bindings[],
  ) {
    super();
    this.readable = true;
    reader.wake = () => {
      this.readable = true;
    };
  }

  public override read(): Bindings | null {
    if (this.done) {
      return null;
    }
    try {
      while (this.bindingsIndex === this.bindings.length) {
        const result = this.scan.readAt(this.position, this.opened);
        if (result === 'pending') {
          this.readable = false;
          return null;
        }
        if (result === 'end') {
          this.finish();
          this.close();
          return null;
        }
        this.bindings = this.toBindings(this.evaluate(result.record), this.position);
        this.bindingsIndex = 0;
        this.position++;
      }
    } catch (error: unknown) {
      // An error of the data reaches every reader, and one of evaluating references only this one
      this.destroy(<Error> error);
      return null;
    }
    return this.bindings[this.bindingsIndex++];
  }

  protected override _end(destroy: boolean): void {
    this.scan.leave(this.reader);
    super._end(destroy);
  }
}

/**
 * The scans of each query execution. A scan never outlives its query, as the data may have changed after it.
 */
export class SharedScans {
  private readonly scans = new WeakMap<object, SharedScan[]>();

  /**
   * Join the scan of the records of an operation, or start one.
   * @param scope The query execution, or undefined to not share.
   * @param mappingSource The operation.
   * @param reader The identity of the reader.
   * @param references The references it reads.
   * @param open Fetches the data.
   */
  public join(
    scope: object | undefined,
    mappingSource: MappingSource,
    reader: ISharedScanReader,
    references: string[],
    open: () => Promise<IMappingSourceRecordReader>,
  ): SharedScan {
    const scans = scope ? this.scans.get(scope) ?? [] : [];
    if (scope) {
      this.scans.set(scope, scans);
    }
    let scan = scans.find(candidate =>
      readsSameRecords(candidate.mappingSource, mappingSource) && candidate.join(reader, references));
    if (!scan) {
      scan = new SharedScan(mappingSource, open());
      // Every reader handles a rejection itself
      scan.opened.catch(() => {});
      scan.join(reader, references);
      scans.push(scan);
    }
    return scan;
  }
}
