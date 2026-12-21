import type { AsyncIterator } from 'asynciterator';
import { ArrayIterator, BufferedIterator } from 'asynciterator';
import { SharedIterator } from '../lib/SharedIterator';

describe('SharedIterator', () => {
  let source: AsyncIterator<number>;
  let shared: SharedIterator<number>;

  beforeEach(() => {
    source = new ArrayIterator([ 0, 1, 2 ], { autoStart: false });
    shared = new SharedIterator(source, 2);
  });

  it('should give every item to each reader, also if one is done before another one starts', async() => {
    const [ first, second ] = [ shared.createReader()!, shared.createReader()! ];
    await expect(first.toArray()).resolves.toEqual([ 0, 1, 2 ]);
    await expect(second.toArray()).resolves.toEqual([ 0, 1, 2 ]);
  });

  it('should give every item to readers that are created after the source has ended', async() => {
    await expect(shared.createReader()!.toArray()).resolves.toEqual([ 0, 1, 2 ]);
    await expect(shared.createReader()!.toArray()).resolves.toEqual([ 0, 1, 2 ]);
  });

  it('should not create more readers than expected, as it no longer keeps the first items', () => {
    expect(shared.createReader()).toBeDefined();
    expect(shared.createReader()).toBeDefined();
    expect(shared.createReader()).toBeUndefined();
  });

  it('should wake its readers when the source gives more items', async() => {
    const buffer = new BufferedIterator<number>({ autoStart: false });
    shared = new SharedIterator(buffer, 2);
    const results = [ shared.createReader()!.toArray(), shared.createReader()!.toArray() ];
    await new Promise(setImmediate);
    (<any> buffer)._push(0);
    await new Promise(setImmediate);
    (<any> buffer)._push(1);
    buffer.close();
    await expect(Promise.all(results)).resolves.toEqual([[ 0, 1 ], [ 0, 1 ]]);
  });

  it('should give an error of the source to every reader, after the items before it', async() => {
    const [ first, second ] = [ shared.createReader()!, shared.createReader()! ];
    expect(first.read()).toBe(0);
    source.destroy(new Error('Broken source'));
    await expect(first.toArray()).rejects.toThrow('Broken source');

    expect(second.read()).toBe(0);
    await expect(second.toArray()).rejects.toThrow('Broken source');
  });

  it('should only destroy the source once its last reader leaves', () => {
    const [ first, second ] = [ shared.createReader()!, shared.createReader()! ];
    expect(first.read()).toBe(0);
    first.destroy();
    expect(first.read()).toBeNull();
    expect(source.done).toBe(false);
    expect(second.read()).toBe(0);
    second.destroy();
    expect(source.done).toBe(true);
  });

  it('should create no reader after its last reader left early', () => {
    shared.createReader()!.destroy();
    expect(shared.createReader()).toBeUndefined();
  });
});
