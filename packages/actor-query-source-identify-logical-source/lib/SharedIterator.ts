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

function ignoreEvent(): void {
  // Nothing to do
}

/**
 * Reads an iterator once for several readers, which each get all of its items at their own pace.
 * A reader never waits for another one, as the two sides of a hash join would wait for each other forever.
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
   * @param remainingReaders The number of readers that are to be created, after which items are not kept for new ones.
   */
  public constructor(public readonly source: AsyncIterator<T>, private remainingReaders: number) {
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
   * Check if new readers can still get all items.
   * @return If not all expected readers were created.
   */
  public acceptsReaders(): boolean {
    return this.start !== undefined;
  }

  /**
   * Create an iterator over all items of the source.
   * @return The iterator.
   * @throws Error if all expected readers were created.
   */
  public createReader(): AsyncIterator<T> {
    const reader = this.addReader();
    this.remainingReaders--;
    if (this.remainingReaders === 0) {
      this.start = undefined;
    }
    return reader;
  }

  /**
   * Get the item after a link, which is read from the source if no reader was past the link yet.
   * @param link The link to the first item, or the last item that a reader has read.
   * @return The next item, or undefined if there is none yet or anymore.
   */
  public readAfter(link: ILink<T>): ILinkedItem<T> | undefined {
    if (!link.next) {
      const item = this.source.read();
      if (item !== null) {
        link.next = { item, next: undefined };
      }
    }
    return link.next;
  }

  /**
   * Remove a reader that has ended. After the last one, the source is closed if no reader is still to be created, and
   * read to its end otherwise, which closes it too.
   * @param reader The reader.
   */
  public removeReader(reader: SharedIteratorReader<T>): void {
    this.readers.delete(reader);
    if (this.readers.size > 0 || this.source.done) {
      return;
    }
    if (this.start && !this.error) {
      this.addReader().on('error', ignoreEvent).on('data', ignoreEvent);
    } else {
      this.source.destroy();
    }
  }

  private addReader(): SharedIteratorReader<T> {
    if (!this.start) {
      throw new Error('All expected readers of the shared iterator were created');
    }
    const reader = new SharedIteratorReader(this, this.start);
    this.readers.add(reader);
    return reader;
  }
}

/**
 * One reader of a {@link SharedIterator}.
 */
class SharedIteratorReader<T> extends AsyncIterator<T> {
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
    const next = this.shared.readAfter(this.position);
    if (next) {
      this.position = next;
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
