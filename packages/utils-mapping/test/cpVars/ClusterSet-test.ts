import { AssertionClusterSet } from '../../lib/cpVars/AssertionClusterSet';
import { predicateRange, rangeOfPosition, subjectRange, tripleTermRange } from '../../lib/cpVars/RangeSet';
import { DF } from '../../lib/cpVars/rdfDatatypes';
import type { PinChildren } from '../../lib/cpVars/TermClusterSet';

/**
 * @fileoverview The invariant the memos of an assertion conjunction rest on: every write moves the revision of a
 * cluster set on, and no read does.
 */

/** The set with its protected writes opened up, so that a case can reach one on its own. */
type OpenedSet = AssertionClusterSet & {
  copyInto: (target: AssertionClusterSet) => void;
  dropGroup: (group: number) => void;
  mergeGroupIds: (from: number, to: number) => { oldGroup: number; newGroup: number } | undefined;
};

describe('cluster set revision', () => {
  const termA = DF.namedNode('ex://a');

  /** A set holding `x` and `y` in groups of their own. */
  function twoGroups(): AssertionClusterSet {
    const set = new AssertionClusterSet(rangeOfPosition);
    set.getGroup('x');
    set.getGroup('y');
    return set;
  }

  describe('every write moves the stamp on', () => {
    /**
     * Runs a write and reports whether the stamp moved.
     * @param set - The set to write to
     * @param write - The write to make
     * @returns whether {@link AssertionClusterSet.revision} differs afterwards
     */
    function moves(set: AssertionClusterSet, write: () => void): boolean {
      const before = set.revision;
      write();
      return set.revision !== before;
    }

    it('clear', () => {
      const set = twoGroups();
      expect(moves(set, () => set.clear())).toBe(true);
    });

    it('getGroup, where it creates the group', () => {
      const set = new AssertionClusterSet(rangeOfPosition);
      expect(moves(set, () => set.getGroup('x'))).toBe(true);
    });

    it('remove, where the group survives it', () => {
      // Three members, so that removing one leaves a live group and `dropGroup` does not run - which is
      // what makes this the `touch` of `remove` alone rather than of either.
      const set = new AssertionClusterSet(rangeOfPosition);
      set.unifyGroups(set.getGroup('x'), set.getGroup('y'));
      set.unifyGroups(set.getGroup('y'), set.getGroup('z'));
      expect(moves(set, () => set.remove('x'))).toBe(true);
      expect(set.valuesOf(set.getGroup('y'))).toHaveLength(2);
    });

    it('unifyGroups', () => {
      const set = twoGroups();
      expect(moves(set, () => void set.unifyGroups(set.getGroup('x'), set.getGroup('y')))).toBe(true);
    });

    it('setTerm', () => {
      const set = twoGroups();
      expect(moves(set, () => void set.setTerm(set.getGroup('x'), termA))).toBe(true);
    });

    it('narrowRange', () => {
      const set = twoGroups();
      expect(moves(set, () => void set.narrowRange(set.getGroup('x'), subjectRange))).toBe(true);
    });

    it('assertTriplePin, where it shapes the group', () => {
      const set = twoGroups();
      expect(moves(set, () => void set.assertTriplePin(set.getGroup('x')))).toBe(true);
    });

    it('dropGroup', () => {
      const set = <OpenedSet> new AssertionClusterSet(rangeOfPosition);
      const group = set.getGroup('x');
      expect(moves(set, () => set.dropGroup(group))).toBe(true);
      expect(set.groups()).toEqual([]);
    });

    it('mergeGroupIds', () => {
      const set = <OpenedSet> new AssertionClusterSet(rangeOfPosition);
      const left = set.getGroup('x');
      const right = set.getGroup('y');
      expect(moves(set, () => void set.mergeGroupIds(left, right))).toBe(true);
    });

    it('copyInto, which stamps the set it writes rather than the one it reads', () => {
      const source = <OpenedSet> new AssertionClusterSet(rangeOfPosition);
      source.unifyGroups(source.getGroup('x'), source.getGroup('y'));
      const target = new AssertionClusterSet(rangeOfPosition);
      const sourceStamp = source.revision;
      expect(moves(target, () => source.copyInto(target))).toBe(true);
      // The set being read is not written, so its own stamp stands still.
      expect(source.revision).toBe(sourceStamp);
    });

    it('assertTermTypeRange, which writes state of its own before it narrows', () => {
      const set = twoGroups();
      expect(moves(set, () => void set.assertTermTypeRange(set.getGroup('x'), predicateRange))).toBe(true);
      expect(set.assertedRangeOf(set.getGroup('x'))).toEqual(predicateRange);
    });

    it('migrateGroupData, reached by merging two groups that both carry an asserted range', () => {
      const set = twoGroups();
      set.assertTermTypeRange(set.getGroup('x'), subjectRange);
      set.assertTermTypeRange(set.getGroup('y'), subjectRange);
      expect(moves(set, () => void set.unifyGroups(set.getGroup('x'), set.getGroup('y')))).toBe(true);
    });
  });

  describe('a read leaves the stamp alone', () => {
    it('so that a memo taken off the set survives being read again', () => {
      const set = twoGroups();
      set.setTerm(set.getGroup('x'), termA);
      const children = <PinChildren> set.assertTriplePin(set.getGroup('y'));
      const before = set.revision;

      set.groupOf('x');
      set.getGroup('x');
      set.valuesOf(set.groupOf('x')!);
      set.groups();
      set.representativeOf(set.groupOf('x')!);
      set.pinOf(set.groupOf('y')!);
      set.termOf(set.groupOf('x')!);
      set.childrenOf(set.groupOf('y')!);
      set.rangeOf(set.groupOf('y')!);
      set.assertedRangeOf(set.groupOf('x')!);
      set.resolveGroup(children.subject);
      // Already shaped, so this answers rather than writes.
      set.assertTriplePin(set.groupOf('y')!);

      expect(set.revision).toBe(before);
    });
  });

  describe('a stamp is unique to one state of one set', () => {
    it('so a clone never reports what the set it came from reports', () => {
      const set = twoGroups();
      set.setTerm(set.getGroup('x'), termA);
      const copy = set.clone();
      expect(copy.revision).not.toBe(set.revision);
      // The copy holds the same state, which is exactly why the stamp may not be the same.
      expect(copy.termOf(copy.getGroup('x'))).toEqual(termA);
      expect(copy.revision).not.toBe(set.revision);
    });

    it('so two sets built the same way never collide', () => {
      const stamps = new Set<number>();
      for (let index = 0; index < 8; index++) {
        const set = new AssertionClusterSet(rangeOfPosition);
        stamps.add(set.revision);
        set.getGroup('x');
        stamps.add(set.revision);
        set.narrowRange(set.getGroup('x'), tripleTermRange);
        stamps.add(set.revision);
      }
      expect(stamps.size).toBe(24);
    });

    it('so a set the conjunction adopts cannot hand back a stamp of the set it replaces', () => {
      const original = twoGroups();
      const seen = original.revision;
      // What `AssertionConjunction.assertWeakly` does: try on a clone, then take the clone's set over.
      const attempt = original.clone();
      attempt.setTerm(attempt.getGroup('x'), termA);
      expect(attempt.revision).toBeGreaterThan(seen);
    });
  });
});

describe('the values of a group', () => {
  it('start with its representative, and follow the set', () => {
    const set = new AssertionClusterSet(rangeOfPosition);
    set.unifyGroups(set.getGroup('y'), set.getGroup('z'));
    expect(set.valuesOf(set.getGroup('z'))).toEqual([ 'y', 'z' ]);
    expect(set.representativeOf(set.getGroup('z'))).toBe('y');
    set.unifyGroups(set.getGroup('x'), set.getGroup('z'));
    expect(set.valuesOf(set.getGroup('z'))).toEqual([ 'x', 'y', 'z' ]);
    expect(set.representativeOf(set.getGroup('z'))).toBe('x');
  });

  it('are none for a group that nothing names', () => {
    const set = new AssertionClusterSet(rangeOfPosition);
    const { subject } = <PinChildren> set.assertTriplePin(set.getGroup('o'));
    expect(set.representativeOf(subject)).toBeUndefined();
  });
});
