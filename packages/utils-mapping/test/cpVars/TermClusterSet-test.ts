import { AssertionClusterSet } from '../../lib/cpVars/AssertionClusterSet';
import { literalRange, predicateRange, rangeOfPosition, subjectRange } from '../../lib/cpVars/RangeSet';
import { DF } from '../../lib/cpVars/rdfDatatypes';
import type { PinChildren } from '../../lib/cpVars/TermClusterSet';
import type { TermConstruction } from '../../lib/cpVars/TermConstruction';
import { tripleTermConstruction } from '../../lib/cpVars/TermConstruction';

function newSet(): AssertionClusterSet {
  return new AssertionClusterSet(rangeOfPosition);
}

/** Unifies the groups of two values, reporting whether they can hold the same value. */
function unify(set: AssertionClusterSet, left: string, right: string): boolean {
  return set.unifyGroups(set.getGroup(left), set.getGroup(right));
}

/** Whether the set still holds a group. */
function holds(set: AssertionClusterSet, group: number): boolean {
  return set.groups().includes(group);
}

const termA = DF.namedNode('ex://a');
const termB = DF.namedNode('ex://b');
const termC = DF.namedNode('ex://c');
const ground = DF.quad(termA, termB, termC);

describe('termClusterSet', () => {
  describe('term pins', () => {
    it('keeps a term the group is pinned to', () => {
      const set = newSet();
      expect(set.setTerm(set.getGroup('x'), termA)).toBe(true);
      expect(set.termOf(set.getGroup('x'))).toEqual(termA);
    });

    it('reports a conflict rather than raising it', () => {
      const set = newSet();
      set.setTerm(set.getGroup('x'), termA);
      expect(set.setTerm(set.getGroup('x'), termB)).toBe(false);
    });

    it('carries a pin over a merge, and reports the conflict of two', () => {
      const set = newSet();
      set.setTerm(set.getGroup('x'), termA);
      set.getGroup('y');
      expect(unify(set, 'x', 'y')).toBe(true);
      expect(set.termOf(set.getGroup('y'))).toEqual(termA);

      const conflicting = newSet();
      conflicting.setTerm(conflicting.getGroup('x'), termA);
      conflicting.setTerm(conflicting.getGroup('y'), termB);
      expect(unify(conflicting, 'x', 'y')).toBe(false);
    });
  });

  describe('shapes', () => {
    it('gives a group three positions of its own', () => {
      const set = newSet();
      const children = <PinChildren> set.assertTriplePin(set.getGroup('o'));
      expect(children).not.toBe(false);
      expect(new Set(Object.values(children)).size).toBe(3);
      // Asking again is the same shape, not a second one.
      expect(set.assertTriplePin(set.getGroup('o'))).toEqual(children);
    });

    it('holds the positions in groups nothing names, which survive on their own', () => {
      const set = newSet();
      const { subject } = <PinChildren> set.assertTriplePin(set.getGroup('o'));
      expect(set.valuesOf(subject)).toEqual([]);
      expect(set.setTerm(subject, termA)).toBe(true);
      expect(set.termOf(subject)).toEqual(termA);
    });

    it('unifies the positions of two shapes met on one group', () => {
      const set = newSet();
      // `?o ≡ <<( ?a … )>>` and `?o ≡ <<( ?b … )>>` say `?a ≡ ?b`, which is what the decomposition is.
      const first = <PinChildren> set.assertTriplePin(set.getGroup('o'));
      set.setTerm(first.subject, termA);
      set.assertTriplePin(set.getGroup('x'));
      expect(unify(set, 'o', 'x')).toBe(true);
      // Everything known about the subject of `?o` is now known about the subject of `?x`.
      expect(set.termOf(<number> set.childrenOf(set.getGroup('x'))?.subject)).toEqual(termA);
    });

    it('decomposes a ground triple term against a shape', () => {
      const set = newSet();
      const { subject } = <PinChildren> set.assertTriplePin(set.getGroup('o'));
      expect(set.setTerm(set.getGroup('o'), ground)).toBe(true);
      expect(set.termOf(subject)).toEqual(termA);
    });

    it('contradicts a shape against a term that is not a triple term', () => {
      const set = newSet();
      set.assertTriplePin(set.getGroup('o'));
      expect(set.setTerm(set.getGroup('o'), termA)).toBe(false);
    });

    it('refuses a shape a group whose range holds no triple term', () => {
      const set = newSet();
      expect(set.narrowRange(set.getGroup('g'), subjectRange)).toBe(true);
      expect(set.assertTriplePin(set.getGroup('g'))).toBe(false);
    });

    it('gives every position the range that position admits', () => {
      const set = newSet();
      const { predicate } = <PinChildren> set.assertTriplePin(set.getGroup('o'));
      expect([ ...set.rangeOf(predicate) ]).toEqual([ ...predicateRange ]);
      // Which is the same reason a shape on a *subject* position is a contradiction: it confines the
      // nesting of shapes to the `object` chain.
      const { subject } = <PinChildren> set.assertTriplePin(set.getGroup('t'));
      expect(set.assertTriplePin(subject)).toBe(false);
    });

    it('drains the merges a decomposition sets off through a work list', () => {
      const set = newSet();
      // `?o ≡ <<( ?a ?b ?c )>>` twice over, with a nested shape in the object of one of them: merging the
      // two decomposes, and merging the objects decomposes again.
      const first = <PinChildren> set.assertTriplePin(set.getGroup('o'));
      const nested = <PinChildren> set.assertTriplePin(first.object);
      set.setTerm(nested.subject, termA);
      const second = <PinChildren> set.assertTriplePin(set.getGroup('x'));
      const otherNested = <PinChildren> set.assertTriplePin(second.object);
      set.setTerm(otherNested.predicate, termB);
      expect(unify(set, 'o', 'x')).toBe(true);
      const object = <number> set.childrenOf(set.getGroup('o'))?.object;
      const deep = set.childrenOf(object)!;
      expect(set.termOf(deep.subject)).toEqual(termA);
      expect(set.termOf(deep.predicate)).toEqual(termB);
    });
  });

  describe('the occurs check', () => {
    it('refuses a group a shape it is itself a position of', () => {
      const set = newSet();
      const children = <PinChildren> set.assertTriplePin(set.getGroup('o'));
      // `?o ≡ <<( … ?o )>>` - a triple term is strictly larger than each of its positions.
      expect(set.unifyGroups(set.getGroup('o'), children.object)).toBe(false);
    });

    it('keeps finding a cycle a refused run left behind', () => {
      const set = newSet();
      const children = <PinChildren> set.assertTriplePin(set.getGroup('o'));
      expect(set.unifyGroups(set.getGroup('o'), children.object)).toBe(false);
      // The refused run is not known to be acyclic, so the next one looks at every group, not only its own.
      expect(unify(set, 'a', 'b')).toBe(false);
    });

    it('refuses a merge that closes a cycle rather than one that only makes one deeper', () => {
      const set = newSet();
      const outer = <PinChildren> set.assertTriplePin(set.getGroup('o'));
      const inner = <PinChildren> set.assertTriplePin(outer.object);
      expect(set.unifyGroups(set.getGroup('o'), inner.object)).toBe(false);
    });
  });

  describe('liveness', () => {
    it('keeps a group a live shape points at when its last member leaves', () => {
      const set = newSet();
      const { subject } = <PinChildren> set.assertTriplePin(set.getGroup('o'));
      // `?s ≡ SUBJECT(?o)`: the position is now the group of `?s`.
      expect(set.unifyGroups(set.getGroup('s'), subject)).toBe(true);
      const shared = set.getGroup('s');
      set.remove('s');
      // Dropping it would leave the shape of `?o` naming a group that is no longer there.
      expect(set.childrenOf(set.getGroup('o'))?.subject).toBe(set.resolveGroup(shared));
      expect(holds(set, set.resolveGroup(shared))).toBe(true);
    });

    it('prunes an owner whose shape no longer points at the group', () => {
      const set = newSet();
      const { subject } = <PinChildren> set.assertTriplePin(set.getGroup('o'));
      expect(set.unifyGroups(set.getGroup('s'), subject)).toBe(true);
      const shared = set.resolveGroup(set.getGroup('s'));
      // `?x` has no shape, so it owns no position: an index entry naming it is stale.
      const stale = set.getGroup('x');
      const opened = <{ partToOwners: Record<number, Set<number>> }> <unknown> set;
      opened.partToOwners[shared] = new Set([ stale, set.getGroup('o') ]);
      set.remove('s');
      expect(holds(set, shared)).toBe(true);
      expect([ ...opened.partToOwners[shared] ]).toEqual([ set.getGroup('o') ]);
    });

    it('still drops a group nothing points at and nothing constrains', () => {
      const set = newSet();
      unify(set, 'x', 'y');
      const group = set.getGroup('x');
      set.remove('x');
      expect(holds(set, group)).toBe(false);
    });
  });

  describe('shapes of any construction', () => {
    /** Constructs a literal from its text and its language tag, as STRLANG does. */
    const languageLiteral: TermConstruction = {
      functionName: 'strlang',
      range: literalRange,
      coversRange: false,
      construct: ([ text, language ]) => DF.literal(text.value, language.value),
      getParts: term => term.termType === 'Literal' && term.language !== '' ?
          [ DF.literal(term.value), DF.literal(term.language) ] :
        undefined,
      decidesSamePartsAs: other => other === languageLiteral,
    };

    /** A set that lets a test give a group the shape of a construction. */
    class ShapedSet extends AssertionClusterSet {
      public setShape(name: string, construction: TermConstruction, partNames: string[]): boolean {
        const parts = partNames.map(partName => this.getGroup(partName));
        return this.setPin(this.getGroup(name), { kind: 'shape', construction, parts });
      }
    }

    it('equates the parts of two that meet', () => {
      const set = new ShapedSet(rangeOfPosition);
      set.setShape('x', languageLiteral, [ 'text', 'language' ]);
      set.setShape('y', languageLiteral, [ 'otherText', 'otherLanguage' ]);
      expect(set.groupOf('text')).not.toBe(set.groupOf('otherText'));
      expect(unify(set, 'x', 'y')).toBe(true);
      expect(set.groupOf('text')).toBe(set.groupOf('otherText'));
      expect(set.groupOf('language')).toBe(set.groupOf('otherLanguage'));
    });

    it('keeps the term of a triple term that meets the shape of another one', () => {
      const set = newSet();
      set.assertTriplePin(set.getGroup('x'));
      set.setTerm(set.getGroup('x'), ground);
      expect(set.termOf(set.getGroup('x'))).toEqual(ground);
      // The group of ?y is the larger one, so it is the one that survives
      set.assertTriplePin(set.getGroup('y'));
      unify(set, 'y', 'z');
      expect(set.termOf(set.getGroup('y'))).toBeUndefined();
      expect(unify(set, 'x', 'y')).toBe(true);
      expect(set.termOf(set.getGroup('y'))).toEqual(ground);
    });

    it('decides the parts of one that meets a term, or reports that it does not have the shape', () => {
      const set = new ShapedSet(rangeOfPosition);
      set.setShape('x', languageLiteral, [ 'text', 'language' ]);
      expect(set.setTerm(set.getGroup('x'), DF.literal('stop', 'en'))).toBe(true);
      expect(set.termOf(set.getGroup('text'))).toEqual(DF.literal('stop'));
      expect(set.termOf(set.getGroup('language'))).toEqual(DF.literal('en'));

      set.setShape('y', languageLiteral, [ 'text', 'language' ]);
      expect(set.setTerm(set.getGroup('y'), DF.literal('stop'))).toBe(false);
    });

    it('reports that no term has two shapes of other term types', () => {
      const set = new ShapedSet(rangeOfPosition);
      set.setShape('x', languageLiteral, [ 'text', 'language' ]);
      expect(set.assertTriplePin(set.getGroup('x'))).toBe(false);
    });
  });

  it('constructs a triple term, unless a position does not admit its term', () => {
    expect(tripleTermConstruction.construct([ termA, termB, termC ])).toEqual(ground);
    expect(tripleTermConstruction.construct([ DF.literal('a'), termB, termC ])).toBeUndefined();
  });
});
