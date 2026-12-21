import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';
import { termToString } from 'rdf-string';
import type { KnownBinding } from '../KnownBindings';
import {
  getKnownBindingOfGenerator,
  getKnownBindingOfTerm,
  getKnownStringValue,
  getTermOfKnownBinding,
  isKnownStringLiteral,
  isMorePrecise,
  knownBindingsMayBeEqual,
} from '../KnownBindings';
import { FUNCTION_MAPPING_IRI_SAFE } from '../MappingFunctionNames';
import type { TermGenerator, VaryingValuePart } from '../TermGenerators';
import {
  generateTermOfPartTexts,
  getPartEncoding,
  getStringValuePart,
  getTermGenerator,
  getVaryingParts,
  isOpaqueValuePart,
  sameTermsHaveSamePartTexts,
} from '../TermGenerators';
import { encodeForIri } from '../ValueEncoding';
import { constantFoldOperator, exprAsGroundedTerm } from './partialExpressionEvaluation';
import type { RangeSet } from './RangeSet';
import { DF, triplePositions } from './rdfDatatypes';
import type { GroupConstraint, Pin } from './TermClusterSet';
import { TermClusterSet } from './TermClusterSet';
import type { TransformationContext } from './transformContext';

/**
 * The function by which `to-iri` encodes the variables of an rml:URI template, which no SPARQL function does exactly:
 * `ENCODE_FOR_URI` raises an error on a lone surrogate, which it replaces.
 */
const FUNCTION_URI_SAFE = 'uri-safe';

/** Gives the group of the value of a variable that an expression reads. */
type GroupOfVariable = (name: string) => number;

/** A call of a stable function, which gives the same term wherever its arguments have the same values. */
interface StableCall {
  functionName: string;
  /** The groups of its arguments. */
  args: readonly number[];
  /** Gives its value for constant arguments, or `undefined` where that is not known. */
  evaluate?: (args: RDF.Term[]) => RDF.Term | undefined;
}

/**
 * The {@link TermClusterSet} of what an operation binds: each of its solutions binds the variables of a group to the
 * same term, or leaves them all unbound. It is a **congruence closure**, as it also groups the values of expressions:
 *
 * - calls of one function on equal arguments are equal: `BIND(UCASE(?a) AS ?x) BIND(UCASE(?b) AS ?y)` equates ?x and ?y
 *   where ?a and ?b are, and a call on constants is a constant.
 * - the call of a term generator whose value splits in one way is a {@link Pin | shape}, so that its value decides the
 *   texts of its parts too: `sameTerm(to-literal(xsd:string, "stop ", ?a), "stop 2")` makes `STR(?a)` "2".
 * - the string value of an xsd:string literal is that literal, so that this makes ?a itself "2" for such an ?a.
 *
 * An assertion conjunction cannot do this: some of its assertions only hold where a variable is bound, so equal values
 * do not make variables equal.
 */
export class BindingClusterSet extends TermClusterSet<string> {
  /** The group of the value of each call, by its {@link signatureOf | signature}. */
  private calls!: Map<string, { call: StableCall; group: number }>;
  /** What the value of a group is known to be, such as the term it is pinned to. */
  private groupToKnownBinding!: Record<number, KnownBinding | undefined>;
  /** Whether no solution binds the variables as the set says, after which nothing else is to be read of it. */
  private contradictory!: boolean;

  /**
   * @param c - The transformation context, to evaluate calls on constants with
   */
  public constructor(private readonly c: TransformationContext) {
    super(name => name);
    this.clear();
  }

  public override clear(): void {
    super.clear();
    this.calls = new Map();
    this.groupToKnownBinding = {};
    this.contradictory = false;
  }

  /**
   * A copy that shares no state with this one, so that either may be extended on its own.
   * @returns the copy
   */
  public clone(): BindingClusterSet {
    const copy = new BindingClusterSet(this.c);
    this.copyInto(copy);
    return copy;
  }

  protected override copyInto(target: BindingClusterSet): void {
    super.copyInto(target);
    target.calls = new Map(this.calls);
    target.groupToKnownBinding = { ...this.groupToKnownBinding };
    target.contradictory = this.contradictory;
  }

  /** Whether no solution binds the variables as the set says. */
  public get isContradictory(): boolean {
    return this.contradictory;
  }

  /**
   * Orders variables by when they were bound, so that the representative of a group is its variable bound first.
   */
  protected override sortValues(values: readonly string[]): string[] {
    const names = new Set(values);
    return this.names().filter(name => names.has(name));
  }

  /**
   * Gets the variables that the set holds, in the order in which they were bound.
   * @returns their names
   */
  public names(): string[] {
    return [ ...this.valueToGroup.keys() ];
  }

  /**
   * Restricts the set to some of its variables, as a projection does: the others are other variables above it.
   * @param names - The names of the variables to keep
   * @returns a copy in which the groups keep what is known of their values, or this set if it holds no other variables
   */
  public restrictedTo(names: ReadonlySet<string>): BindingClusterSet {
    const hiddenNames = this.names().filter(name => !names.has(name));
    if (hiddenNames.length === 0) {
      return this;
    }
    const copy = this.clone();
    for (const name of hiddenNames) {
      copy.remove(name);
    }
    return copy;
  }

  /**
   * Binds a variable to the value of an expression.
   * @param variable - The variable, which nothing binds yet
   * @param expression - The stable expression
   */
  public bind(variable: RDF.Variable, expression: Algebra.Expression): void {
    // The expression goes first, as the variables it reads are bound before this one
    this.equate(expression, this.c.AF.createTermExpression(variable));
  }

  /**
   * Equates the values of two expressions, as the condition `sameTerm(left, right)` does.
   * @param left - A stable expression
   * @param right - Another stable expression
   */
  public equate(left: Algebra.Expression, right: Algebra.Expression): void {
    const [ leftGroup, rightGroup ] = [ this.getGroupOfExpression(left), this.getGroupOfExpression(right) ];
    this.unifyGroups(leftGroup, rightGroup);
  }

  /**
   * Narrows the term types of the terms that a variable is bound to.
   * @param name - The variable
   * @param range - The term types
   */
  public assertTermTypeRange(name: string, range: RangeSet): void {
    if (!this.narrowRange(this.getGroup(name), range)) {
      this.contradictory = true;
    }
  }

  /**
   * Adds what a variable is known to be bound to.
   * @param name - The variable
   * @param knownBinding - What it is known to be bound to, if anything
   */
  public assertKnownBinding(name: string, knownBinding: KnownBinding | undefined): void {
    this.assertKnownBindingOfGroup(this.getGroup(name), knownBinding);
  }

  /**
   * The term that the value of a group is known to be: what the group is pinned to ({@link termOf}), also where that is
   * the shape of a triple term whose positions are all constants.
   * @param group - The group to look up
   * @returns the term, or `undefined` when its value is not known to be one term
   */
  public knownTermOf(group: number): RDF.Term | undefined {
    return getTermOfKnownBinding(this.groupToKnownBinding[this.resolveGroup(group)]);
  }

  /**
   * Gets what a variable is known to be bound to.
   * @param name - The variable
   * @returns what it is known to be bound to, or `undefined` if nothing is known
   */
  public knownBindingOf(name: string): KnownBinding | undefined {
    const group = this.groupOf(name);
    return group === undefined ? undefined : this.groupToKnownBinding[group];
  }

  /**
   * Gets the variables whose values those of some variables determine: a call is determined by its arguments, and a
   * shape determines its parts.
   * @param names - The variables of the set whose values are given, which every solution binds
   * @returns the determined variables, the given ones included
   */
  public namesDeterminedBy(names: Iterable<string>): Set<string> {
    const determined = new Set([ ...names ].map(name => this.groupOf(name)!));
    let previousSize: number;
    do {
      previousSize = determined.size;
      for (const { call, group } of this.calls.values()) {
        if (call.args.every(arg => determined.has(arg))) {
          determined.add(this.resolveGroup(group));
        }
      }
      // This visits the parts it adds too
      for (const group of determined) {
        for (const part of this.partsOf(group)) {
          determined.add(part);
        }
      }
    } while (determined.size > previousSize);
    return new Set([ ...determined ].flatMap(group => this.valuesOf(group)));
  }

  /**
   * Gets the group of the value of an expression, which it creates where no group has that value yet. Creating it says
   * nothing new of the other groups.
   * @param expression - A stable expression
   * @param groupOfVariable - Gives the group of each variable it reads, by default that of the variable in the set
   * @returns the group
   */
  public getGroupOfExpression(
    expression: Algebra.Expression,
    groupOfVariable: GroupOfVariable = name => this.getGroup(name),
  ): number {
    return expression.subType === Algebra.ExpressionTypes.TERM ?
      this.getGroupOfTerm(expression.term, groupOfVariable) :
      this.getGroupOfCallExpression(
        <Algebra.OperatorExpression | Algebra.NamedExpression> expression,
        groupOfVariable,
      );
  }

  /**
   * Gets the group of a term, as {@link getGroupOfExpression} does.
   * @param term - A variable, a constant, or a triple term
   * @param groupOfVariable - Gives the group of each variable it holds, by default that of the variable in the set
   * @returns the group
   */
  public getGroupOfTerm(term: RDF.Term, groupOfVariable: GroupOfVariable = name => this.getGroup(name)): number {
    switch (term.termType) {
      case 'Variable':
        return groupOfVariable(term.value);
      case 'Quad':
        return this.getGroupOfTriple(triplePositions
          .map(position => this.getGroupOfTerm(term[position], groupOfVariable)));
      default:
        return this.getGroupPinnedTo({ kind: 'term', term });
    }
  }

  /**
   * Gets the group of the value of a call.
   * @param expression - The call, of an operator or a named function
   * @param groupOfVariable - Gives the group of each variable it reads
   * @returns the group
   */
  private getGroupOfCallExpression(
    expression: Algebra.OperatorExpression | Algebra.NamedExpression,
    groupOfVariable: GroupOfVariable,
  ): number {
    const generator = getTermGenerator(expression);
    if (generator !== undefined) {
      return this.getGroupOfGeneratedTerm(generator, groupOfVariable);
    }
    const args = expression.args.map(arg => this.getGroupOfExpression(arg, groupOfVariable));
    if (expression.subType === Algebra.ExpressionTypes.NAMED) {
      return expression.name.value === FUNCTION_MAPPING_IRI_SAFE ?
        this.getGroupOfEncodedText(args[0], encodeForIri) :
        this.getGroupOfCall({ functionName: expression.name.value, args });
    }
    switch (expression.operator) {
      case 'str':
        return this.getGroupOfStringValue(args[0]);
      case 'triple':
        return this.getGroupOfTriple(args);
      default:
        return this.getGroupOfCall(callOfOperator(this.c, expression.operator, args));
    }
  }

  /**
   * Gets the group of the value of a term generator, by the texts of its varying parts.
   * @param generator - The term generator
   * @param groupOfVariable - Gives the group of each variable it reads
   * @returns the group
   */
  private getGroupOfGeneratedTerm(generator: TermGenerator, groupOfVariable: GroupOfVariable): number {
    const partTexts = getVaryingParts(generator)
      .map(part => this.getGroupOfPartText(generator, part, groupOfVariable));
    if (getStringValuePart(generator) !== undefined) {
      return partTexts[0];
    }
    const group = sameTermsHaveSamePartTexts(generator, generator) ?
      this.getGroupPinnedTo({ kind: 'generator', generator, partTexts }) :
      this.getGroupOfCall(callOfGenerator(generator, partTexts));
    return this.assertKnownBindingOfGroup(group, getKnownBindingOfGenerator(generator));
  }

  /**
   * Gets the group of the text that a term generator inserts for a varying part.
   * @param generator - The term generator
   * @param part - The varying part
   * @param groupOfVariable - Gives the group of each variable it reads
   * @returns the group of the text, as an xsd:string literal
   */
  private getGroupOfPartText(
    generator: TermGenerator,
    part: VaryingValuePart,
    groupOfVariable: GroupOfVariable,
  ): number {
    const value = isOpaqueValuePart(part) ?
      this.getGroupOfExpression(part.expression, groupOfVariable) :
      groupOfVariable(part.value);
    const encode = getPartEncoding(generator, part);
    return encode === undefined ? this.getGroupOfStringValue(value) : this.getGroupOfEncodedText(value, encode);
  }

  /**
   * Gets the group of the string value of a term, which an xsd:string literal is itself.
   * @param value - The group of the term
   * @returns the group of its string value, as an xsd:string literal
   */
  private getGroupOfStringValue(value: number): number {
    return this.assertKnownBindingOfGroup(
      this.getGroupOfCall(callOfOperator(this.c, 'str', [ value ])),
      getKnownStringValue(this.groupToKnownBinding[value]),
    );
  }

  /**
   * Gets the group of the encoded string value of a term.
   * @param value - The group of the term
   * @param encode - The encoding, of an IRI or URI template
   * @returns the group of the encoded text, as an xsd:string literal
   */
  private getGroupOfEncodedText(value: number, encode: (stringValue: string) => string): number {
    return this.assertKnownBindingOfGroup(this.getGroupOfCall({
      functionName: encode === encodeForIri ? FUNCTION_MAPPING_IRI_SAFE : FUNCTION_URI_SAFE,
      args: [ this.getGroupOfStringValue(value) ],
      evaluate: ([ stringValue ]) => DF.literal(encode(stringValue.value)),
    }), getKnownStringValue());
  }

  /**
   * Gets the group of a triple term.
   * @param positions - The groups of its subject, predicate and object
   * @returns the group
   */
  private getGroupOfTriple(positions: number[]): number {
    const [ subject, predicate, object ] = positions;
    return this.getGroupPinnedTo({ kind: 'triple', subject, predicate, object });
  }

  /**
   * Gets the group of the value that a pin says.
   * @param pin - The pin
   * @returns the group
   */
  private getGroupPinnedTo(pin: Pin): number {
    const knownGroup = this.groupOfCall(this.callOfPin(pin));
    if (knownGroup !== undefined) {
      return knownGroup;
    }
    const group = this.createEmptyGroup();
    this.setPin(group, pin);
    return this.resolveGroup(group);
  }

  /**
   * Gets the group of the value of a call on groups.
   * @param call - The call
   * @returns the group
   */
  private getGroupOfCall(call: StableCall): number {
    const knownGroup = this.groupOfCall(call);
    if (knownGroup !== undefined) {
      return knownGroup;
    }
    const group = this.createEmptyGroup();
    const work: GroupConstraint[] = [];
    this.registerCall(call, group, work);
    this.resolveAllConstraints(work);
    return this.resolveGroup(group);
  }

  /**
   * Gets the call that gives the value that a pin says: a constant, or the construction of a shape from its parts.
   * @param pin - The pin
   * @returns the call
   */
  private callOfPin(pin: Pin): StableCall {
    switch (pin.kind) {
      case 'term':
        return { functionName: `constant ${termToString(pin.term)}`, args: []};
      case 'triple':
        return callOfOperator(this.c, 'triple', [ pin.subject, pin.predicate, pin.object ]);
      case 'generator':
        return callOfGenerator(pin.generator, pin.partTexts);
    }
  }

  /**
   * Establishes constraints as any {@link TermClusterSet} does, and remembers whether one contradicts the set.
   * @param work - The constraints to establish, which establishing them adds to
   * @returns `false` on a contradiction
   */
  protected override resolveAllConstraints(work: GroupConstraint[]): boolean {
    const isEstablished = super.resolveAllConstraints(work);
    this.contradictory ||= !isEstablished;
    return isEstablished;
  }

  /**
   * Adds what the value of a group is known to be.
   * @param group - The group, which exists
   * @param knownBinding - What it is known to be, if anything
   * @returns the group of the value from now on, as knowing more of it may merge the group with others
   */
  private assertKnownBindingOfGroup(group: number, knownBinding: KnownBinding | undefined): number {
    const term = getTermOfKnownBinding(knownBinding);
    if (term === undefined) {
      const work: GroupConstraint[] = [];
      if (!this.learnKnownBinding(group, knownBinding, work)) {
        this.contradictory = true;
      }
      this.resolveAllConstraints(work);
    } else {
      this.setTerm(group, term);
    }
    return this.resolveGroup(group);
  }

  /**
   * Records what the value of a group is known to be, unless something is known already that is no less precise, and
   * queues what this entails of the calls that read the group.
   * @param group - The group, which exists
   * @param knownBinding - What it is known to be, if anything
   * @param work - The work list to queue onto
   * @returns `false` if it is known to be something else
   */
  private learnKnownBinding(group: number, knownBinding: KnownBinding | undefined, work: GroupConstraint[]): boolean {
    const known = this.groupToKnownBinding[group];
    if (!knownBindingsMayBeEqual(known, knownBinding)) {
      return false;
    }
    if (knownBinding !== undefined && (known === undefined || isMorePrecise(knownBinding, known))) {
      this.groupToKnownBinding[group] = knownBinding;
      for (const [ , { call, group: value }] of this.callsReading(group)) {
        this.entailByCall(call, value, work);
      }
    }
    return true;
  }

  /**
   * Records the group of the value of a call, or queues that it is the group recorded for the same call.
   * @param call - The call
   * @param group - The group of its value
   * @param work - The work list to queue onto
   */
  private registerCall(call: StableCall, group: number, work: GroupConstraint[]): void {
    const signature = this.signatureOf(call);
    const known = this.calls.get(signature);
    if (known === undefined) {
      const resolvedCall = { ...call, args: call.args.map(arg => this.resolveGroup(arg)) };
      this.calls.set(signature, { call: resolvedCall, group });
      this.entailByCall(resolvedCall, group, work);
    } else {
      work.push({ kind: 'unify', left: known.group, right: group });
    }
  }

  /**
   * Queues what a call entails of its value: the string value of an xsd:string literal is that literal, and a call on
   * constants is a constant.
   * @param call - The call, whose arguments are resolved
   * @param group - The group of its value
   * @param work - The work list to queue onto
   */
  private entailByCall(call: StableCall, group: number, work: GroupConstraint[]): void {
    const { functionName, args, evaluate } = call;
    if (functionName === 'str' && isKnownStringLiteral(this.groupToKnownBinding[args[0]])) {
      work.push({ kind: 'unify', left: args[0], right: group });
      return;
    }
    const terms = args.map(arg => this.knownTermOf(arg));
    const term = terms.every(argument => argument !== undefined) ? evaluate?.(terms) : undefined;
    if (term !== undefined) {
      work.push({ kind: 'pin', group, pin: { kind: 'term', term }});
    }
  }

  /**
   * The group that is recorded for the value of a call, without creating one for it.
   * @param call - The call
   * @returns the group, or `undefined` if there is none
   */
  private groupOfCall(call: StableCall): number | undefined {
    const known = this.calls.get(this.signatureOf(call));
    return known && this.resolveGroup(known.group);
  }

  /**
   * Gets the text by which calls are the same: their function and the groups of their arguments.
   * @param call - The call
   * @returns the signature
   */
  private signatureOf(call: StableCall): string {
    return JSON.stringify([ call.functionName, ...call.args.map(arg => this.resolveGroup(arg)) ]);
  }

  /**
   * Gets the calls that read a group.
   * @param group - The group
   * @returns their signatures, with the calls and the groups of their values
   */
  private callsReading(group: number): [ string, { call: StableCall; group: number } ][] {
    return [ ...this.calls ].filter(([ , { call }]) => call.args.includes(group));
  }

  protected override entailByPin(group: number, pin: Pin, work: GroupConstraint[]): boolean {
    this.registerCall(this.callOfPin(pin), group, work);
    return pin.kind !== 'term' || this.learnKnownBinding(group, getKnownBindingOfTerm(pin.term), work);
  }

  protected override entailByMerge(oldGroup: number, newGroup: number, work: GroupConstraint[]): boolean {
    const knownBinding = this.groupToKnownBinding[oldGroup];
    delete this.groupToKnownBinding[oldGroup];
    // The calls that read the old group read the new one from now on
    const movedCalls = this.callsReading(oldGroup);
    for (const [ signature ] of movedCalls) {
      this.calls.delete(signature);
    }
    for (const [ , { call, group }] of movedCalls) {
      this.registerCall(call, group, work);
    }
    return this.learnKnownBinding(newGroup, knownBinding, work);
  }

  /**
   * Any group may be the value or an argument of a call, so it is kept once nothing names it.
   * @param _group - The group to check
   * @returns that it is worth keeping
   */
  protected override isLive(_group: number): boolean {
    return true;
  }
}

/**
 * Gets the call of an operator.
 * @param c - The transformation context, to evaluate it on constants with
 * @param operator - The operator
 * @param args - The groups of its arguments
 * @returns the call, which gives no value on constants where it is an error or not known
 */
function callOfOperator(c: TransformationContext, operator: string, args: readonly number[]): StableCall {
  return {
    functionName: operator,
    args,
    evaluate: terms => exprAsGroundedTerm(
      constantFoldOperator(c, operator, terms.map(term => c.AF.createTermExpression(term)), new Set()),
    ),
  };
}

/**
 * Gets the call that generates the term of a term generator from the texts of its varying parts.
 * @param generator - The term generator
 * @param partTexts - The groups of those texts
 * @returns the call, whose function is the generator without its varying parts
 */
function callOfGenerator(generator: TermGenerator, partTexts: readonly number[]): StableCall {
  const parts = generator.parts.map(part => typeof part === 'string' ? part : null);
  return {
    functionName: JSON.stringify({ ...generator, parts }),
    args: partTexts,
    evaluate: terms => generateTermOfPartTexts(generator, terms.map(term => term.value)),
  };
}
