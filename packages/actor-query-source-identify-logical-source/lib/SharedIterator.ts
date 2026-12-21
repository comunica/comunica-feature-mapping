import { AsyncIterator } from 'asynciterator';

/**
 * An item that links to the next one, so that it is freed once every reader is past it.
 */
interface ILinkedItem<T> {
  item?: T;
  next?: ILinkedItem<T>;
}

/**
 * Reads an iterator once for several readers, which each get all of its items at their own pace.
 * A reader never waits for another one, as the two sides of a hash join would wait for each other forever.
 */
export class SharedIterator<T> {
  /**
   * The link to the first item, for the readers that are still to be created.
   */
  private start?: ILinkedItem<T> = {};
  private lastItem = this.start!;
  private readonly readers = new Set<SharedIteratorReader<T>>();
  private error?: Error;

  /**
   * @param source The iterator to read, which is destroyed once its last reader leaves early.
   * @param expectedReaders The number of readers after which items are no longer kept for new ones.
   */
  public constructor(private readonly source: AsyncIterator<T>, private expectedReaders: number) {
    const wakeReaders = (): void => {
      for (const reader of this.readers) {
        reader.readable = true;
      }
    };
    source.on('readable', wakeReaders);
    source.on('end', wakeReaders);
    source.on('error', (error: Error) => {
      this.error = error;
      wakeReaders();
    });
  }

  /**
   * Create an iterator over all items of the source.
   * @return The iterator, or undefined if the first items are gone.
   */
  public createReader(): AsyncIterator<T> | undefined {
    if (!this.start) {
      return undefined;
    }
    const reader = new SharedIteratorReader(this, this.start);
    this.readers.add(reader);
    this.expectedReaders--;
    if (this.expectedReaders === 0) {
      this.start = undefined;
    }
    return reader;
  }

  /**
   * Read the item after the last one that any reader has read.
   * @return The item, or undefined if there is none yet or anymore.
   */
  public readNextItem(): ILinkedItem<T> | undefined {
    const item = this.source.read();
    if (item === null) {
      return undefined;
    }
    this.lastItem.next = { item };
    this.lastItem = this.lastItem.next;
    return this.lastItem;
  }

  /**
   * Get how the source stopped.
   * @return Its error, true if it ended, or false if it may give more items.
   */
  public getEnd(): Error | boolean {
    return this.error ?? this.source.done;
  }

  /**
   * Stop reading the source for a reader.
   * @param reader The reader, which has ended.
   */
  public removeReader(reader: SharedIteratorReader<T>): void {
    this.readers.delete(reader);
    if (this.readers.size === 0 && !this.source.done) {
      this.start = undefined;
      this.source.destroy();
    }
  }
}

/**
 * One reader of a {@link SharedIterator}.
 */
class SharedIteratorReader<T> extends AsyncIterator<T> {
  /**
   * @param shared The iterator to read from.
   * @param lastRead The link to the first item, and then the last item that was read.
   */
  public constructor(private readonly shared: SharedIterator<T>, private lastRead: ILinkedItem<T>) {
    super();
    this.readable = true;
  }

  public override read(): T | null {
    if (this.done) {
      return null;
    }
    const next = this.lastRead.next ?? this.shared.readNextItem();
    if (next) {
      this.lastRead = next;
      return next.item!;
    }
    this.readable = false;
    const end = this.shared.getEnd();
    if (end === true) {
      this.close();
    } else if (end) {
      this.destroy(end);
    }
    return null;
  }

  protected override _end(destroy?: boolean): void {
    super._end(destroy);
    // An ended reader can stay referenced, and must not keep the items after its position
    this.lastRead = {};
    this.shared.removeReader(this);
  }
}
