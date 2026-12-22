import { AsyncIterator } from 'asynciterator';

/**
 * A position between two items, which links to the item after it once that is read.
 */
interface ILink<T> {
  next: ILinkedItem<T> | undefined;
}

/**
 * An item that links to the next one, so that it is freed once every reader is past it.
 */
interface ILinkedItem<T> extends ILink<T> {
  item: T;
}

/**
 * Reads an iterator once for several readers, which each get all of its items at their own pace.
 * Unlike AsyncIterator#clone, it frees items that every reader has read, closes the source, and gives an error to every
 * reader.
 */
export class SharedIterator<T> {
  /**
   * The link to the first item, for the readers that are still to be created.
   */
  private start: ILink<T> | undefined = { next: undefined };
  private readonly readers = new Set<SharedIteratorReader<T>>();
  /**
   * The error of the source, if it failed.
   */
  public error: Error | undefined;

  /**
   * @param source The iterator to read.
   * @param remainingReaders The number of readers to create, after which items are not kept for new ones.
   * @param maxLead The number of items that a reader can be ahead of another one before it waits for it. It must be
   *   infinite if one reader can be read in full before another one, as in a hash join.
   */
  public constructor(
    public readonly source: AsyncIterator<T>,
    private remainingReaders: number,
    private readonly maxLead: number,
  ) {
    source.on('readable', () => this.wakeReaders());
    source.on('end', () => this.wakeReaders());
    source.on('error', (error: Error) => {
      this.error = error;
      this.wakeReaders();
    });
  }

  /**
   * Check if new readers can still get all items.
   * @return If not all expected readers were created, and the source was not closed early.
   */
  public acceptsReaders(): boolean {
    return this.start !== undefined;
  }

  /**
   * Create an iterator over all items of the source.
   * @return The iterator.
   * @throws Error if new readers are not accepted.
   */
  public createReader(): AsyncIterator<T> {
    if (!this.start) {
      throw new Error('The shared iterator does not accept new readers');
    }
    const reader = new SharedIteratorReader(this, this.start);
    this.readers.add(reader);
    this.remainingReaders--;
    if (this.remainingReaders === 0) {
      this.start = undefined;
    }
    return reader;
  }

  /**
   * Read the next item of the source for a reader that has read all kept items.
   * @param reader The reader.
   * @return The item, or undefined if there is none yet or anymore, or if the reader has to wait for another one.
   */
  public readSource(reader: SharedIteratorReader<T>): ILinkedItem<T> | undefined {
    const item = this.isTooFarAhead(reader) ? null : this.source.read();
    if (item === null) {
      return undefined;
    }
    // A reader that waited for this one can continue
    this.wakeReaders();
    return { item, next: undefined };
  }

  /**
   * Remove a reader that has ended, and close the source if it was the last one.
   * @param reader The reader.
   */
  public removeReader(reader: SharedIteratorReader<T>): void {
    this.readers.delete(reader);
    this.wakeReaders();
    if (this.readers.size === 0 && !this.source.done) {
      this.start = undefined;
      this.source.destroy();
    }
  }

  private isTooFarAhead(reader: SharedIteratorReader<T>): boolean {
    for (const other of this.readers) {
      if (reader.readCount - other.readCount >= this.maxLead) {
        return true;
      }
    }
    return false;
  }

  private wakeReaders(): void {
    for (const reader of this.readers) {
      reader.readable = true;
    }
  }
}

/**
 * One reader of a {@link SharedIterator}.
 */
class SharedIteratorReader<T> extends AsyncIterator<T> {
  /**
   * The number of items that were read.
   */
  public readCount = 0;

  /**
   * @param shared The iterator to read from.
   * @param position The link to the first item, and then the last item that was read.
   */
  public constructor(private readonly shared: SharedIterator<T>, private position: ILink<T>) {
    super();
    this.readable = true;
  }

  public override read(): T | null {
    if (this.done) {
      return null;
    }
    this.position.next ??= this.shared.readSource(this);
    if (this.position.next) {
      const { next } = this.position;
      this.position = next;
      this.readCount++;
      return next.item;
    }
    this.readable = false;
    if (this.shared.error) {
      this.destroy(this.shared.error);
    } else if (this.shared.source.done) {
      this.close();
    }
    return null;
  }

  protected override _end(destroy?: boolean): void {
    super._end(destroy);
    // An ended reader can stay referenced, and must not keep the items after its position
    this.position = { next: undefined };
    this.shared.removeReader(this);
  }
}
