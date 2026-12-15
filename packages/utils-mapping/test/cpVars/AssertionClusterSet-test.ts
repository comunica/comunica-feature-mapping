import { AssertionClusterSet } from '../../lib/cpVars/AssertionClusterSet';
import { objectRange, rangeOfPosition, subjectRange, tripleTermRange } from '../../lib/cpVars/RangeSet';

describe('assertionClusterSet', () => {
  describe('liveness', () => {
    // A condition that narrowed a group's range - `isTRIPLE(?x)`, `isIRI`, `isLITERAL`, `isBLANK` - still
    // constrains the single member it falls to, which the transfer through a `BIND(?y AS ?x)` does at
    // once, `?x` leaving the group it just put `?y` in. Dropping it there would discard the whole
    // condition from Θ, and so from the rewritten query.
    it('keeps a group an asserted range narrowed when its last member leaves', () => {
      const set = new AssertionClusterSet(rangeOfPosition);
      set.unifyGroups(set.getGroup('x'), set.getGroup('y'));
      const group = set.getGroup('x');
      set.assertTermTypeRange(group, tripleTermRange);

      set.remove('x');

      const survivor = set.groupOf('y');
      expect(survivor).toBeDefined();
      expect(set.assertedRangeOf(survivor!)).toEqual(tripleTermRange);
    });

    // The other side: a group at the top range - nothing asserted of it - carries nothing its last member
    // is still constrained by, so it drops as before.
    it('still drops a group nothing narrowed when its last member leaves', () => {
      const set = new AssertionClusterSet(rangeOfPosition);
      set.unifyGroups(set.getGroup('x'), set.getGroup('y'));
      const group = set.getGroup('x');
      expect(set.assertedRangeOf(group)).toEqual(objectRange);

      set.remove('x');

      expect(set.groupOf('y')).toBeUndefined();
    });
  });

  describe('forgetting an asserted range', () => {
    // What the operation already guarantees is forgotten, and must not stay known below it either.
    it('widens the range back to what the set works out', () => {
      const set = new AssertionClusterSet(rangeOfPosition);
      set.unifyGroups(set.getGroup('x'), set.getGroup('y'));
      const group = set.getGroup('x');
      set.assertTermTypeRange(group, subjectRange);

      set.forgetAssertedRange(group);

      expect(set.rangeOf(group)).toEqual(objectRange);
    });
  });
});
