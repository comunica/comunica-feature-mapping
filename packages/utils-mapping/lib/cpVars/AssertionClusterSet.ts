import { objectRange } from './RangeSet';
import type { RangeSet } from './RangeSet';
import type { TriplePosition } from './rdfDatatypes';
import { triplePositions } from './rdfDatatypes';
import type { PinChildren } from './TermClusterSet';
import { TermClusterSet } from './TermClusterSet';
import { tripleTermConstruction } from './TermConstruction';

/**
 * The {@link TermClusterSet} an {@link AssertionConjunction} is built on:
 * groups of variables that `sameTerm` conditions equate, opening the shape of a triple term where a condition reads one
 * of its positions, and remembering which part of a group's range it was *told* rather than worked out.
 *
 * That last part is here rather than in {@link TermClusterSet} because it is not a fact about groups at all
 * - it is about writing them back out as a condition, which only a conjunction ever does. The set narrows a
 * range from wherever it can, and those narrowings hold wherever the group is written, so restating them
 * would say nothing and would grow the condition on every pass.
 *
 * The asserted range is kept apart from the one the set works out, and {@link rangeOf} is their meet, which gives
 * the invariant everything else relies on: **the asserted range always contains the effective one**. So the
 * asserted half never decides anything the effective half does not, and forgetting it widens the effective one.
 */
export class AssertionClusterSet extends TermClusterSet<string> {
  /** Maps group ID to the part of its range a condition asserted, rather than worked out; absent when nothing was */
  protected groupToAssertedRange!: Record<number, RangeSet>;

  /**
   * @param positionRange - The term types a position of a triple term admits
   */
  public constructor(private readonly positionRange: (position: TriplePosition) => RangeSet) {
    super(name => name);
    this.clear();
  }

  public override clear(): void {
    super.clear();
    this.groupToAssertedRange = {};
  }

  /**
   * A copy that shares no state with this one, so that either may be mutated on its own.
   * @returns the copy
   */
  public clone(): AssertionClusterSet {
    const copy = new AssertionClusterSet(this.positionRange);
    this.copyInto(copy);
    return copy;
  }

  protected override copyInto(target: AssertionClusterSet): void {
    super.copyInto(target);
    target.groupToAssertedRange = { ...this.groupToAssertedRange };
  }

  /**
   * Orders variables lexicographically, which unlike the order in which conditions mention them does not change as the
   * pushdown moves conditions, so that it writes the same representatives when it runs again.
   */
  protected override sortValues(values: readonly string[]): string[] {
    return values.toSorted((left, right) => left.localeCompare(right));
  }

  /**
   * Gives a group the shape of a triple term, creating an anonymous group per position where it has none.
   * @param group - The group to shape
   * @returns the group per position, or `false` when the group cannot hold a triple term
   */
  public assertTriplePin(group: number): PinChildren | false {
    const resolved = this.resolveGroup(group);
    const known = this.childrenOf(resolved);
    if (known !== undefined) {
      // It is already known to be a triple term
      return known;
    }
    const parts = triplePositions.map(position => this.createPositionGroup(position));
    if (this.setPin(resolved, { kind: 'shape', construction: tripleTermConstruction, parts })) {
      return this.childrenOf(resolved)!;
    }
    return false;
  }

  /**
   * Creates an anonymous group for one position of a triple term, holding what that position admits and no more.
   * @param position - The position it stands for
   * @returns the new group
   */
  private createPositionGroup(position: TriplePosition): number {
    const group = this.createEmptyGroup();
    this.groupToRange[group] = this.positionRange(position);
    return group;
  }

  /**
   * The part of {@link rangeOf} a condition asserted, as against the part we worked out for ourselves.
   * @param group - The group to look up
   * @returns the asserted term types, the top of the lattice when nothing was asserted
   */
  public assertedRangeOf(group: number): RangeSet {
    return this.groupToAssertedRange[this.resolveGroup(group)] ?? objectRange;
  }

  public override rangeOf(group: number): RangeSet {
    const storedRange = this.storedRangeOf(group);
    const assertedRange = this.groupToAssertedRange[this.resolveGroup(group)];
    return assertedRange === undefined ? storedRange : storedRange.meet(assertedRange);
  }

  /**
   * Narrows the group's range with something a condition *asserts* of it, which {@link assertedRangeOf}
   * reports back and everything else treats as an ordinary narrowing.
   * @param group - The group to narrow
   * @param range - The term types the condition asserts its value has
   * @returns `false` when nothing is left for it to be, or when its pin is not one of those terms
   */
  public assertTermTypeRange(group: number, range: RangeSet): boolean {
    this.touch();
    const resolved = this.resolveGroup(group);
    this.groupToAssertedRange[resolved] = this.assertedRangeOf(resolved).meet(range);
    return this.admitsRange(resolved);
  }

  /**
   * Forgets what a condition asserted of the group's range, which widens {@link rangeOf} back to what the set works
   * out. Like {@link remove}, it drops a group that no longer says anything.
   * @param group - The group to forget the asserted range of
   */
  public forgetAssertedRange(group: number): void {
    this.touch();
    const resolved = this.resolveGroup(group);
    delete this.groupToAssertedRange[resolved];
    if (!this.isLive(resolved)) {
      this.dropGroup(resolved);
    }
  }

  /**
   * Carries the asserted range of the disappearing group over: both groups hold one value, so it is asserted
   * of that value whichever of them it was asserted of.
   * @param oldGroup - The group disappearing
   * @param newGroup - The group surviving
   */
  protected override migrateGroupData(oldGroup: number, newGroup: number): void {
    super.migrateGroupData(oldGroup, newGroup);
    const inheritedRange = this.groupToAssertedRange[oldGroup];
    if (inheritedRange !== undefined) {
      this.groupToAssertedRange[newGroup] = this.assertedRangeOf(newGroup).meet(inheritedRange);
    }
    delete this.groupToAssertedRange[oldGroup];
  }

  /**
   * A group whose range a condition narrowed carries information however few members it has. Without this,
   * `FILTER(isTRIPLE(?x))` would be dropped as soon as its group falls to one member.
   * @param group - The group to check
   * @returns whether it is worth keeping
   */
  protected override carriesInformation(group: number): boolean {
    // A meet only ever shrinks, so a range that is not the top is one something narrowed.
    return super.carriesInformation(group) || this.assertedRangeOf(group).size < objectRange.size;
  }

  protected override dropGroup(group: number): void {
    super.dropGroup(group);
    delete this.groupToAssertedRange[group];
  }
}
