import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GTFS_MADRID_BENCH_FORMATS } from '../lib/gtfsMadridBench';
import { KROWN_INSTANCE_NAMES, KROWN_SUITE } from '../lib/krownInstances';
import type { References } from '../lib/references';
import { getReferenceByInstance } from '../lib/references';

describe('references', () => {
  describe('getReferenceByInstance', () => {
    it('gives the reference commit of each instance', () => {
      expect(getReferenceByInstance({ '3333333cccc': [ 'a', 'b' ], '4444444dddd': [ 'c' ], '5555555eeee': []}))
        .toEqual(new Map([[ 'a', '3333333cccc' ], [ 'b', '3333333cccc' ], [ 'c', '4444444dddd' ]]));
    });

    it('throws for an instance with more than one reference commit', () => {
      expect(() => getReferenceByInstance({ '3333333cccc': [ 'a' ], '4444444dddd': [ 'a' ]}))
        .toThrow('The instance a has more than one reference commit');
    });
  });

  describe('references.json', () => {
    const references = <References> JSON.parse(readFileSync(join(__dirname, '..', 'references.json'), 'utf8'));

    it('names full commits, as CI fetches each by its hash', () => {
      for (const reference of Object.keys(references)) {
        expect(reference).toMatch(/^[\da-f]{40}$/u);
      }
    });

    it('gives every measured instance one reference commit, and no other instance', () => {
      expect([ ...getReferenceByInstance(references).keys() ].sort()).toEqual([
        ...KROWN_INSTANCE_NAMES.map(name => `${KROWN_SUITE} - ${name}`),
        ...Object.values(GTFS_MADRID_BENCH_FORMATS)
          .flatMap(({ suite, queryNames }) => queryNames.map(name => `${suite} - ${name}`)),
      ].sort());
    });

    it('lists the instances of each reference commit', () => {
      for (const instances of Object.values(references)) {
        expect(instances.length).toBeGreaterThan(0);
      }
    });
  });
});
