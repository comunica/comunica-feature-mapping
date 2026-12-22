import type { AsyncIterator } from 'asynciterator';
import { ArrayIterator, BufferedIterator } from 'asynciterator';
import { SharedIterator } from '../lib/SharedIterator';

describe('SharedIterator', () => {
  let source: AsyncIterator<number>;
  let shared: SharedIterator<number>;

  beforeEach(() => {
    source = new ArrayIterator([ 0, 1, 2 ], { autoStart: false });
    shared = new SharedIterator(source, 2, Number.POSITIVE_INFINITY);
  });

  it('should give every item to each reader, also if one is done before another one starts', async() => {
    const [ first, second ] = [ shared.createReader(), shared.createReader() ];
    await expect(first.toArray()).resolves.toEqual([ 0, 1, 2 ]);
    await expect(second.toArray()).resolves.toEqual([ 0, 1, 2 ]);
  });

  it('should give every item to readers that are created after the source has ended', async() => {
    await expect(shared.createReader().toArray()).resolves.toEqual([ 0, 1, 2 ]);
    await expect(shared.createReader().toArray()).resolves.toEqual([ 0, 1, 2 ]);
  });

  it('should not accept more readers than expected, as it no longer keeps the first items', () => {
    shared.createReader();
    expect(shared.acceptsReaders()).toBe(true);
    shared.createReader();
    expect(shared.acceptsReaders()).toBe(false);
    expect(() => shared.createReader()).toThrow('The shared iterator does not accept new readers');
  });

  it('should wake its readers when the source gives more items', async() => {
    const buffer = new BufferedIterator<number>({ autoStart: false });
    shared = new SharedIterator(buffer, 2, Number.POSITIVE_INFINITY);
    const results = [ shared.createReader().toArray(), shared.createReader().toArray() ];
    await new Promise(setImmediate);
    (<any> buffer)._push(0);
    await new Promise(setImmediate);
    (<any> buffer)._push(1);
    buffer.close();
    await expect(Promise.all(results)).resolves.toEqual([[ 0, 1 ], [ 0, 1 ]]);
  });

  it('should give an error of the source to every reader, after the items before it', async() => {
    const [ first, second ] = [ shared.createReader(), shared.createReader() ];
    expect(first.read()).toBe(0);
    source.destroy(new Error('Broken source'));
    await expect(first.toArray()).rejects.toThrow('Broken source');

    expect(second.read()).toBe(0);
    await expect(second.toArray()).rejects.toThrow('Broken source');
  });

  it('should only destroy the source once its last reader leaves', () => {
    const [ first, second ] = [ shared.createReader(), shared.createReader() ];
    expect(first.read()).toBe(0);
    first.destroy();
    expect(first.read()).toBeNull();
    expect(source.done).toBe(false);
    expect(second.read()).toBe(0);
    second.destroy();
    expect(source.done).toBe(true);
  });

  it('should not accept readers after it closed the source', () => {
    shared.createReader().destroy();
    expect(source.done).toBe(true);
    expect(shared.acceptsReaders()).toBe(false);
  });

  describe('with a maximum lead', () => {
    beforeEach(() => {
      shared = new SharedIterator(source, 2, 1);
    });

    it('should let a reader wait until the other one has read the kept items', async() => {
      const [ first, second ] = [ shared.createReader(), shared.createReader() ];
      expect([ first.read(), first.read(), first.read() ]).toEqual([ 0, null, null ]);
      expect([ second.read(), second.read(), second.read() ]).toEqual([ 0, 1, null ]);
      await expect(Promise.all([ first.toArray(), second.toArray() ])).resolves.toEqual([[ 1, 2 ], [ 2 ]]);
    });

    it('should let a reader continue if the one that it waits for leaves', async() => {
      const [ first, second ] = [ shared.createReader(), shared.createReader() ];
      const items = first.toArray();
      await new Promise(setImmediate);
      expect(source.done).toBe(false);
      second.destroy();
      await expect(items).resolves.toEqual([ 0, 1, 2 ]);
    });
  });
});
