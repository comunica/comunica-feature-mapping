import type * as RDF from '@rdfjs/types';
import type { TermGenerator } from '../TermGenerators';
import { getPartTextsGeneratingTerm, sameTermsHaveSamePartTexts } from '../TermGenerators';
import { ClusterSet } from './ClusterSet';
import { iriRange, literalRange, objectRange, RangeSet, tripleTermRange } from './RangeSet';
import type { TriplePosition } from './rdfDatatypes';
import { DF, triplePositions } from './rdfDatatypes';

/** The groups a triple pin holds its three components in, one per position. */
export type PinChildren = Readonly<Record<TriplePosition, number>>;

/**
 * The constraint a group carries: every value in it equals what the pin says.
 *
 * A `term` pin *is* the value, where a {@link Shape} fixes a value only once all of its parts are decided, and
 * constrains it partially until then. A shape holds group ids rather than terms, which is what makes a part nobody
 * named an *anonymous* group: it unifies and carries a pin and a range like any other, while contributing
 * nothing to the values of the set.
 */
export type Pin = Shape | { kind: 'term'; term: RDF.Term };

/** A term that decides its parts, each of which is a group in its own right. */
export type Shape = TriplePin | GeneratorPin;

/** The shape of a triple term, whose parts are its three positions. */
export type TriplePin = { kind: 'triple' } & PinChildren;

/**
 * The shape of the term of a term generator whose value splits in one way ({@link sameTermsHaveSamePartTexts}), whose
 * parts are the texts of its varying parts, as xsd:string literals.
 */
export interface GeneratorPin {
  kind: 'generator';
  generator: TermGenerator;
  /** The group of the text of each varying part, in order. */
  partTexts: readonly number[];
}

/**
 * One thing that has to hold of the groups, and does not yet: two of them hold the same value, or one of
 * them carries a pin.
 *
 * Collected rather than applied on the spot, since establishing either may establish further ones - merging
 * two groups meets their pins, and meeting two pins merges the groups their positions name - and recursing
 * would re-enter a merge halfway through the one running.
 */
export type GroupConstraint =
  { kind: 'pin'; group: number; pin: Pin } | { kind: 'unify'; left: number; right: number };

/**
 * What comes of meeting the two pins a group is asked to carry at once: the pin it is left with, plus what
 * meeting them *entailed* about other groups. A meet no value satisfies is reported as `false` instead.
 */
export interface PinMeet {
  /** The pin the group keeps - the more informative of the two. */
  pin: Pin;
  /** What meeting the two entailed, for the work list to establish in turn. */
  entailed: GroupConstraint[];
}

/**
 * A {@link ClusterSet} whose groups may be *pinned*: every value in the group equals what the pin says - a
 * term, or the shape of a term whose parts are groups in their own right.
 *
 * {@link setPin} reports a pin conflict rather than raising it, as for an assertion conjunction it is an ordinary
 * contradiction. **Ranges** live here too: the term types that the value of a group may have.
 *
 * A pin makes the child DAG a real graph, and two invariants keep it well founded:
 *
 * - **occurs check**: a group may not reach itself through the triple terms it is pinned to, `?o ≡ <<( ?o ... )>>`
 *   having no solution. Checked once a whole work list settles rather than as each pin lands, since a merge closes a
 *   cycle just as a pin does - and only from the groups that work list touched, the rest of the graph having
 *   been acyclic before it ran ({@link hasCycle}).
 * - **liveness**: a group that is the child of a live pin survives {@link remove} however few members it
 *   has left, or the pin pointing at it would dangle.
 */
export abstract class TermClusterSet<T> extends ClusterSet<T> {
  /** Maps group ID to what the group is pinned to (if anything) - read through {@link pinOf}. */
  protected groupToPin!: Record<number, Pin | undefined>;
  /** Maps group ID to the term types its value may have - read through {@link storedRangeOf}. */
  protected groupToRange!: Record<number, RangeSet>;
  /**
   * A history of oldGroups (keys) that got merged into newGroups (values).
   * Needed to dereference removed groups still used in a pin.
   */
  protected groupMergeHistory!: Record<number, number>;
  /**
   * The reverse of {@link partsOf}, keyed by *resolved* group: the groups whose shape holds this one in
   * one of its parts. It is what {@link isPinChild} reads instead of walking every pin there is, that
   * question being asked on every {@link ClusterSet.remove}.
   *
   * Kept as an over-approximation the lookup verifies against the pins themselves, so that the only thing
   * maintenance owes it is never to *lose* an owner: entries move with the group they are keyed by
   * ({@link migrateGroupData}) and are dropped with it ({@link dropGroup}), while an owner whose pin has
   * moved on is pruned the next time it is read.
   */
  private pinChildToOwners!: Record<number, Set<number>>;
  /**
   * Whether the last work list to settle left the pins acyclic, which is what lets {@link hasCycle} start
   * from the groups a run touched rather than from every group there is. Cleared by a run that gives up
   * halfway, since the constraints it did establish may have closed a cycle nothing went on to check.
   *
   * `false` is *not known to be acyclic*, never *cyclic*. Nothing reads it as an answer: all it decides is
   * where {@link hasCycle} starts from, so being wrong about it the safe way costs a walk of every group
   * and nothing else.
   */
  private acyclic!: boolean;

  /**
   * @param toId - How to transform a value into its string key
   */
  public constructor(toId: (value: T) => string) {
    super(toId);
    this.clear();
  }

  public override clear(): void {
    super.clear();
    this.groupToPin = {};
    this.groupToRange = {};
    this.groupMergeHistory = {};
    this.pinChildToOwners = {};
    this.acyclic = true;
  }

  protected override copyInto(target: ClusterSet<T>): void {
    super.copyInto(target);
    const copy = <TermClusterSet<T>> target;
    copy.groupToPin = { ...this.groupToPin };
    copy.groupToRange = { ...this.groupToRange };
    copy.groupMergeHistory = { ...this.groupMergeHistory };
    copy.pinChildToOwners = Object.fromEntries(
      Object.entries(this.pinChildToOwners).map(([ child, owners ]) => [ child, new Set(owners) ]),
    );
    copy.acyclic = this.acyclic;
  }

  /**
   * Dereferences a group id through the merge history.
   * @param group - The id to resolve
   * @returns the group it has become, or itself when it is still its own group
   */
  public resolveGroup(group: number): number {
    let resolved = group;
    while (this.groupMergeHistory[resolved] !== undefined) {
      resolved = this.groupMergeHistory[resolved];
    }
    return resolved;
  }

  /**
   * The pin of a group.
   * @param group - The group to look up
   * @returns what it is pinned to, or `undefined` when nothing fixes its value
   */
  public pinOf(group: number): Pin | undefined {
    return this.groupToPin[this.resolveGroup(group)];
  }

  /**
   * The term a group is pinned to.
   * @param group - The group to look up
   * @returns the term, or `undefined` when nothing pins it, or a shape does instead
   */
  public termOf(group: number): RDF.Term | undefined {
    const pin = this.pinOf(group);
    return pin?.kind === 'term' ? pin.term : undefined;
  }

  /**
   * The positions of the triple term a group is pinned to the shape of.
   * @param group - The group to look up
   * @returns the group per position, or `undefined` when it is not pinned to such a shape
   */
  public childrenOf(group: number): PinChildren | undefined {
    const pin = this.pinOf(group);
    if (pin?.kind !== 'triple') {
      return undefined;
    }
    return {
      subject: this.resolveGroup(pin.subject),
      predicate: this.resolveGroup(pin.predicate),
      object: this.resolveGroup(pin.object),
    };
  }

  /**
   * The parts of the shape a group is pinned to: the positions of a triple term, or the texts of a term generator.
   * @param group - The group to look up
   * @returns the groups, none when it is not pinned to a shape
   */
  protected partsOf(group: number): number[] {
    return partGroupsOf(this.pinOf(group)).map(part => this.resolveGroup(part));
  }

  /**
   * The term types a group's value may have.
   * @param group - The group to look up, which exists
   * @returns its range, the top of the lattice when nothing narrowed it
   */
  public rangeOf(group: number): RangeSet {
    return this.storedRangeOf(group);
  }

  /**
   * The range this class stores for a group, which subclasses may meet with ranges they keep apart in {@link rangeOf}.
   * Writes build on this rather than on {@link rangeOf}, so those ranges never leak into the stored one.
   * @param group - The group to look up
   * @returns its stored range, the top of the lattice when nothing narrowed it
   */
  protected storedRangeOf(group: number): RangeSet {
    return this.groupToRange[this.resolveGroup(group)];
  }

  /**
   * Pins a term onto a group.
   * @param group - The group to pin
   * @param term - The term every value of it equals
   * @returns `false` when the group already carries something incompatible, which leaves the set in a state
   * no caller may read
   */
  public setTerm(group: number, term: RDF.Term): boolean {
    return this.setPin(group, { kind: 'term', term });
  }

  /**
   * Pins a group, meeting the pin with whatever the group already carries and draining everything that meet
   * decides ({@link PinMeet}).
   * @param group - The group to pin
   * @param pin - What every value of it equals
   * @returns `false` on a contradiction, after which the set holds no meaningful state
   */
  public setPin(group: number, pin: Pin): boolean {
    return this.resolveAllConstraints([{ kind: 'pin', group, pin }]);
  }

  /**
   * Narrows what terms a group's value may have.
   * @param group - The group to narrow
   * @param range - The term types to narrow it to
   * @returns `false` when nothing is left for it to be, or when its pin is not one of those terms
   */
  public narrowRange(group: number, range: RangeSet): boolean {
    this.touch();
    const resolved = this.resolveGroup(group);
    this.groupToRange[resolved] = this.storedRangeOf(resolved).meet(range);
    return this.admitsRange(resolved);
  }

  /**
   * Whether a group can still hold a value of one of these term types, its pin included.
   * @param group - The group to check
   * @param range - The term types to admit
   * @returns whether something is left for it to be
   */
  public admitsRange(group: number, range: RangeSet = objectRange): boolean {
    const resolved = this.resolveGroup(group);
    const groupRange = this.rangeOf(resolved);
    const pin = this.groupToPin[resolved];
    if (pin === undefined) {
      for (const termType of range) {
        if (groupRange.has(termType)) {
          return true;
        }
      }
      return false;
    }
    return [ ...rangeOfPin(pin) ].every(termType => groupRange.has(termType) && range.has(termType));
  }

  /**
   * Unifies two groups by id.
   * @param left - One group
   * @param right - The other
   * @returns `false` when the two cannot hold the same value
   */
  public unifyGroups(left: number, right: number): boolean {
    return this.resolveAllConstraints([{ kind: 'unify', left, right }]);
  }

  /**
   * Runs a work list of merges and pins to exhaustion.
   * @param work - The constraints to establish, which establishing them adds to
   * @returns `false` on a contradiction
   */
  protected resolveAllConstraints(work: GroupConstraint[]): boolean {
    this.touch();
    // The groups the run pins or merges, which is where a cycle it closed has to pass through.
    const touched: number[] = [];
    while (work.length > 0) {
      const item = work.shift()!;
      let staysValid: boolean;
      if (item.kind === 'unify') {
        const left = this.resolveGroup(item.left);
        const right = this.resolveGroup(item.right);
        touched.push(left, right);
        staysValid = this.unite(left, right, work);
      } else {
        const group = this.resolveGroup(item.group);
        touched.push(group);
        staysValid = this.place(group, item.pin, work);
      }
      if (!staysValid) {
        this.acyclic = false;
        return false;
      }
    }
    // A cycle is closed by a merge just as much as by a pin, so the check is over the settled graph.
    if (this.hasCycle(touched)) {
      this.acyclic = false;
      return false;
    }
    this.acyclic = true;
    return true;
  }

  /**
   * Merges two live groups, queueing whatever meeting their pins decides.
   * @param left - One group
   * @param right - The other
   * @param work - The work list to queue onto
   * @returns `false` on a contradiction
   */
  private unite(left: number, right: number, work: GroupConstraint[]): boolean {
    const merged = this.mergeGroupIds(left, right);
    // Nothing to merge
    if (merged === undefined) {
      return true;
    }
    const { oldGroup, newGroup } = merged;
    this.groupMergeHistory[oldGroup] = newGroup;
    this.migrateGroupData(oldGroup, newGroup);
    // Every group is created with a range, see createEmptyGroup.
    const oldRange = this.groupToRange[oldGroup];
    const oldPin = this.groupToPin[oldGroup];
    delete this.groupToRange[oldGroup];
    delete this.groupToPin[oldGroup];
    // The pin moves onto `newGroup` just below, which is what re-registers its positions.
    this.unregisterPinChildren(oldGroup, oldPin);
    if (!this.narrowRange(newGroup, oldRange)) {
      return false;
    }
    if (oldPin !== undefined && !this.place(newGroup, oldPin, work)) {
      return false;
    }
    const entailed = this.entailedByMerge(oldGroup, newGroup);
    if (entailed === false) {
      return false;
    }
    work.push(...entailed);
    return true;
  }

  /**
   * Puts a pin on a group, meeting it with the one already there and queueing what that decides.
   * @param group - The group to pin
   * @param pin - The pin to place
   * @param work - The work list to queue onto
   * @returns `false` on a contradiction
   */
  private place(group: number, pin: Pin, work: GroupConstraint[]): boolean {
    const currentPin = this.groupToPin[group];
    if (currentPin?.kind === 'term' && pin.kind === 'term') {
      // The term the group is pinned to already entails nothing new
      return currentPin.term.equals(pin.term);
    }
    let keptPin = pin;
    if (currentPin !== undefined) {
      const pinMeet = meetPins(currentPin, pin);
      if (pinMeet === false) {
        return false;
      }
      keptPin = pinMeet.pin;
      work.push(...pinMeet.entailed);
    }
    this.unregisterPinChildren(group, currentPin);
    this.groupToPin[group] = keptPin;
    this.registerPinChildren(group, keptPin);
    // A pin is a range statement too, and the sharper one: a group pinned to a NamedNode holds nothing else.
    if (!this.narrowRange(group, rangeOfPin(keptPin))) {
      return false;
    }
    const entailed = this.entailedByPin(group, pin);
    if (entailed === false) {
      return false;
    }
    work.push(...entailed);
    return true;
  }

  /**
   * What a merge entails besides the meet of the pins, for a subclass that knows more of the values of a group.
   * @param _oldGroup - The group that disappeared, which resolves to the surviving one
   * @param _newGroup - The group surviving
   * @returns the constraints to establish in turn, or `false` on a contradiction
   */
  protected entailedByMerge(_oldGroup: number, _newGroup: number): GroupConstraint[] | false {
    return [];
  }

  /**
   * What a pin entails besides its meet with the pin of the group, for a subclass that knows more of its values.
   * @param _group - The group that was pinned
   * @param _pin - The pin placed on it
   * @returns the constraints to establish in turn, or `false` on a contradiction
   */
  protected entailedByPin(_group: number, _pin: Pin): GroupConstraint[] | false {
    return [];
  }

  /**
   * Whether any group is its own descendant, which no value satisfies: a triple term is strictly larger than
   * each of its components, so `?o ≡ <<( ?o ... )>>` is unsatisfiable - and resolving such a group to a term
   * would not terminate.
   *
   * Descending from `touched` alone is the whole graph's answer whenever the graph was acyclic before the run
   * ({@link acyclic}): a cycle that holds none of the groups the run pinned or merged holds none of its new
   * edges either - the pins of those groups are the only ones it changed, and a merge is the identification
   * of two groups into one of them - so it was there to be found on the way in. Where that does not hold,
   * every group is a root again.
   * @param touched - The groups the run that is settling pinned or merged
   * @returns whether the pins close a cycle
   */
  private hasCycle(touched: readonly number[]): boolean {
    // Done, for example because you already descended top level, and did not find any cycle, can shortcut and stop.
    const done = new Set<number>();
    const onCurPath = new Set<number>();
    const descendHasCycle = (group: number): boolean => {
      const resolved = this.resolveGroup(group);
      if (onCurPath.has(resolved)) {
        return true;
      }
      if (done.has(resolved)) {
        return false;
      }
      onCurPath.add(resolved);
      const cyclic = childGroupsOf(this.childrenOf(resolved)).some(child => descendHasCycle(child));
      onCurPath.delete(resolved);
      done.add(resolved);
      return cyclic;
    };
    const roots = this.acyclic ? touched : Object.keys(this.groupToValues).map(Number);
    return roots.some(group => descendHasCycle(group));
  }

  /**
   * A pinned group still constrains its last remaining member, so it survives {@link remove}.
   * @param group - The group to check
   * @returns whether it is pinned
   */
  protected override carriesInformation(group: number): boolean {
    return this.groupToPin[group] !== undefined;
  }

  /**
   * A group a live pin points at survives however few members it has: it is a *part* of a shape, and
   * dropping it would leave that shape naming a group that is no longer there.
   * @param group - The group to check
   * @returns whether it is worth keeping
   */
  protected override isLive(group: number): boolean {
    return super.isLive(group) || this.isPinChild(group);
  }

  /**
   * Whether some group's shape holds this one in one of its parts, read off {@link pinChildToOwners}
   * and checked against the pins of the owners it names - which is also where an owner that no longer
   * points here is pruned.
   * @param group - The group to look for
   * @returns whether anything points at it
   */
  private isPinChild(group: number): boolean {
    const resolved = this.resolveGroup(group);
    const owners = this.pinChildToOwners[resolved];
    if (owners === undefined) {
      return false;
    }
    for (const owner of owners) {
      if (this.partsOf(owner).includes(resolved)) {
        return true;
      }
      owners.delete(owner);
    }
    delete this.pinChildToOwners[resolved];
    return false;
  }

  /**
   * Records a group as an owner of every part of the pin it just took on.
   * @param owner - The group carrying the pin
   * @param pin - The pin it carries, parts of which are groups when it is a shape
   */
  private registerPinChildren(owner: number, pin: Pin | undefined): void {
    for (const child of partGroupsOf(pin)) {
      const resolved = this.resolveGroup(child);
      if (this.pinChildToOwners[resolved] === undefined) {
        this.pinChildToOwners[resolved] = new Set();
      }
      this.pinChildToOwners[resolved].add(owner);
    }
  }

  /**
   * Takes a group back out as an owner of the parts of a pin it no longer carries.
   * @param owner - The group that carried the pin
   * @param pin - The pin it is losing
   */
  private unregisterPinChildren(owner: number, pin: Pin | undefined): void {
    for (const child of partGroupsOf(pin)) {
      this.pinChildToOwners[this.resolveGroup(child)]?.delete(owner);
    }
  }

  protected override createEmptyGroup(): number {
    const group = super.createEmptyGroup();
    this.groupToPin[group] = undefined;
    this.groupToRange[group] = objectRange;
    return group;
  }

  /**
   * Carries the owners pointing at the disappearing group over: {@link pinChildToOwners} is keyed by
   * resolved group, and this is the point at which the two ids become one.
   * @param oldGroup - The group disappearing
   * @param newGroup - The group surviving
   */
  protected override migrateGroupData(oldGroup: number, newGroup: number): void {
    super.migrateGroupData(oldGroup, newGroup);
    const inherited = this.pinChildToOwners[oldGroup];
    if (inherited !== undefined) {
      delete this.pinChildToOwners[oldGroup];
      const owners = this.pinChildToOwners[newGroup];
      if (owners === undefined) {
        this.pinChildToOwners[newGroup] = inherited;
      } else {
        for (const owner of inherited) {
          owners.add(owner);
        }
      }
    }
  }

  protected override dropGroup(group: number): void {
    super.dropGroup(group);
    this.unregisterPinChildren(group, this.groupToPin[group]);
    delete this.groupToPin[group];
    delete this.groupToRange[group];
    delete this.pinChildToOwners[group];
  }
}

/**
 * The three positions of a shape as a list, for the rules that ask something of every one of them.
 * @param children - The positions of a shape, or `undefined` for a group without one
 * @returns the groups, empty for a group without a shape
 */
export function childGroupsOf(children: PinChildren | undefined): number[] {
  return children === undefined ? [] : [ children.subject, children.predicate, children.object ];
}

/**
 * The parts of the shape a pin is, as a list, for the rules that ask something of every one of them.
 * @param pin - The pin, or `undefined` for a group without one
 * @returns the groups, empty for a pin that is a term
 */
function partGroupsOf(pin: Pin | undefined): readonly number[] {
  if (pin === undefined || pin.kind === 'term') {
    return [];
  }
  return pin.kind === 'triple' ? childGroupsOf(pin) : pin.partTexts;
}

/**
 * The term types of the terms a pin admits.
 * @param pin - The pin
 * @returns the term type of its term, or those of the terms of its shape
 */
function rangeOfPin(pin: Pin): RangeSet {
  switch (pin.kind) {
    case 'term':
      return new RangeSet([ pin.term.termType ]);
    case 'triple':
      return tripleTermRange;
    case 'generator':
      return pin.generator.kind === 'iri' ? iriRange : literalRange;
  }
}

/**
 * The meet of two pins on one group, a shape and a term or two shapes: one value spelt twice, whose parts are pairwise
 * equal too.
 * @param left - One of the two pins
 * @param right - The other, no term if `left` is one
 * @returns what the group is left with plus what the meet entailed, or `false` on a contradiction
 */
function meetPins(left: Pin, right: Pin): PinMeet | false {
  if (left.kind === 'term') {
    return meetPins(right, left);
  }
  if (right.kind === 'term') {
    return left.kind === 'triple' ? meetTripleWithTerm(left, right.term) : meetGeneratorWithTerm(left, right.term);
  }
  if (left.kind === 'generator' && right.kind === 'generator' &&
    !sameTermsHaveSamePartTexts(left.generator, right.generator)) {
    // Both hold, but the parts of one are not those of the other
    return { pin: left, entailed: []};
  }
  const rightParts = partGroupsOf(right);
  return left.kind === right.kind && {
    pin: left,
    entailed: partGroupsOf(left).map((part, index) => ({ kind: 'unify', left: part, right: rightParts[index] })),
  };
}

/**
 * A triple term meeting a shape: the same decomposition two shapes are, with the positions already known.
 * @param shape - The shape the group carries, and the pin it keeps - its positions are groups other things
 * may be equal to, and the term reads back off a shape all of whose positions are decided
 * @param term - The term it has to agree with
 * @returns the pin and the pins its positions take, or `false` when the term is no triple term at all
 */
function meetTripleWithTerm(shape: TriplePin, term: RDF.Term): PinMeet | false {
  if (term.termType === 'Quad' && term.graph.termType === 'DefaultGraph') {
    return {
      pin: shape,
      entailed: triplePositions.map(position =>
        ({ kind: 'pin', group: shape[position], pin: { kind: 'term', term: term[position] }})),
    };
  }
  return false;
}

/**
 * A term meeting the shape of a term generator, whose part texts it decides, as its value splits in one way.
 * @param shape - The shape the group carries
 * @param term - The term it has to agree with, and the pin the group keeps
 * @returns the pin and the pins the part texts take, or `false` when no part texts generate the term
 */
function meetGeneratorWithTerm(shape: GeneratorPin, term: RDF.Term): PinMeet | false {
  const partTexts = getPartTextsGeneratingTerm(shape.generator, term);
  return partTexts !== undefined && {
    pin: { kind: 'term', term },
    entailed: partTexts.map((partText, index) =>
      ({ kind: 'pin', group: shape.partTexts[index], pin: { kind: 'term', term: DF.literal(partText) }})),
  };
}
