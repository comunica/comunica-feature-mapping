import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';
import { termToString } from 'rdf-string';
import type { KnownBinding } from '../KnownBindings';
import {
  getKnownBinding,
  getKnownBindingOfTerm,
  getKnownStringValue,
  getTermOfKnownBinding,
  isKnownStringLiteral,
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
import { DF, triplePositions } from './rdfDatatypes';
import type { GroupConstraint, Pin, Shape } from './TermClusterSet';
import { TermClusterSet } from './TermClusterSet';
import type { TransformationContext } from './transformContext';
import { termIsStaticTerm } from './typeGuards';

/**
 * The function by which `to-iri` encodes the variables of an rml:URI template, which no SPARQL function does exactly:
 * `ENCODE_FOR_URI` raises an error on a lone surrogate, which it replaces.
 */
const FUNCTION_URI_SAFE = 'uri-safe';

/** The operator that gives the string value of a term. */
const FUNCTION_STR = 'str';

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
 * - the call of a term generator whose value splits in one way is a {@link Shape}, so that its value decides the texts
 *   of its parts too: `sameTerm(to-literal(xsd:string, "stop ", ?a), "stop 2")` makes `STR(?a)` "2".
 * - the string value of an xsd:string literal is that literal, so that this makes ?a itself "2" for such an ?a.
 *
 * An assertion conjunction is no congruence closure, since the value of a variable that it only constrains where it is
 * bound may be equal to that of another one without the variables being so.
 */
export class BindingClusterSet extends TermClusterSet<string> {
  /** The group of the value of each call, by its {@link signatureOf | signature}. */
  private calls!: Map<string, { call: StableCall; group: number }>;
  /** What the value of a group is known to be, such as the term it is pinned to. */
  private groupToKnownBinding!: Record<number, KnownBinding | undefined>;
  /** The position at which each variable was bound. */
  private bindingOrder!: Map<string, number>;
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
    this.bindingOrder = new Map();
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
    target.bindingOrder = new Map(this.bindingOrder);
    target.contradictory = this.contradictory;
  }

  /** Whether no solution binds the variables as the set says. */
  public get isContradictory(): boolean {
    return this.contradictory;
  }

  /**
   * Orders variables by when they were bound, so that a representative is bound wherever another variable of its group
   * is read.
   */
  protected override compareValues(left: string, right: string): number {
    return this.bindingOrder.get(left)! - this.bindingOrder.get(right)!;
  }

  /**
   * A copy that names only some of the variables, as a projection does: the others are other variables above it.
   * @param names - The names of the variables to keep
   * @returns the copy, in which the groups keep what is known of their values
   */
  public restrictedTo(names: ReadonlySet<string>): BindingClusterSet {
    const copy = this.clone();
    for (const name of this.valueToGroup.keys()) {
      if (!names.has(name)) {
        copy.remove(name);
      }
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
    const [ leftGroup, rightGroup ] = [ this.groupOfExpression(left), this.groupOfExpression(right) ];
    this.establish(this.unifyGroups(leftGroup, rightGroup));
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
   * @param names - The variables whose values are given, which every solution binds
   * @returns the determined variables, the given ones included
   */
  public namesDeterminedBy(names: Iterable<string>): Set<string> {
    const determined = new Set([ ...names ].map(name => this.getGroup(name)));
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
   * Gets the group of the value of an expression, which it creates where the set does not hold the value yet.
   * @param expression - A stable expression
   * @returns the group
   */
  private groupOfExpression(expression: Algebra.Expression): number {
    if (expression.subType === Algebra.ExpressionTypes.TERM) {
      return this.groupOfTerm(expression.term);
    }
    const group = this.groupOfCallExpression(<Algebra.OperatorExpression | Algebra.NamedExpression> expression);
    this.assertKnownBindingOfGroup(group, getKnownBinding(expression));
    return this.resolveGroup(group);
  }

  /**
   * Gets the group of a term.
   * @param term - A variable, a constant, or a triple term that holds variables
   * @returns the group
   */
  private groupOfTerm(term: RDF.Term): number {
    if (term.termType === 'Variable') {
      return this.getGroup(term.value);
    }
    return termIsStaticTerm(term) ?
      this.groupPinnedTo({ kind: 'term', term }) :
      this.groupOfTriple(triplePositions.map(position => this.groupOfTerm((<RDF.BaseQuad> term)[position])));
  }

  /**
   * Gets the group of the value of a call.
   * @param expression - The call, of an operator or a named function
   * @returns the group
   */
  private groupOfCallExpression(expression: Algebra.OperatorExpression | Algebra.NamedExpression): number {
    const generator = getTermGenerator(expression);
    if (generator !== undefined) {
      return this.groupOfGeneratedTerm(generator);
    }
    const args = expression.args.map(arg => this.groupOfExpression(arg));
    if (expression.subType === Algebra.ExpressionTypes.NAMED) {
      return expression.name.value === FUNCTION_MAPPING_IRI_SAFE ?
        this.groupOfEncodedText(args[0], encodeForIri) :
        this.groupOfCall({ functionName: expression.name.value, args });
    }
    const { operator } = expression;
    switch (operator) {
      case FUNCTION_STR:
        return this.groupOfStringValue(args[0]);
      case 'triple':
        return this.groupOfTriple(args);
      default:
        return this.groupOfCall({ functionName: operator, args, evaluate: terms => this.evaluate(operator, terms) });
    }
  }

  /**
   * Gets the group of the value of a term generator, by the texts of its varying parts.
   * @param generator - The term generator
   * @returns the group
   */
  private groupOfGeneratedTerm(generator: TermGenerator): number {
    const partTexts = getVaryingParts(generator).map(part => this.groupOfPartText(generator, part));
    if (getStringValuePart(generator) !== undefined) {
      return partTexts[0];
    }
    return sameTermsHaveSamePartTexts(generator, generator) ?
      this.groupPinnedTo({ kind: 'generator', generator, partTexts }) :
      this.groupOfCall(callOfGenerator(generator, partTexts));
  }

  /**
   * Gets the group of the text that a term generator inserts for a varying part.
   * @param generator - The term generator
   * @param part - The varying part
   * @returns the group of the text, as an xsd:string literal
   */
  private groupOfPartText(generator: TermGenerator, part: VaryingValuePart): number {
    const value = isOpaqueValuePart(part) ? this.groupOfExpression(part.expression) : this.getGroup(part.value);
    const encode = getPartEncoding(generator, part);
    return encode === undefined ? this.groupOfStringValue(value) : this.groupOfEncodedText(value, encode);
  }

  /**
   * Gets the group of the string value of a term, which an xsd:string literal is itself.
   * @param value - The group of the term
   * @returns the group of its string value, as an xsd:string literal
   */
  private groupOfStringValue(value: number): number {
    return this.groupOfText(getKnownStringValue(this.groupToKnownBinding[value]), {
      functionName: FUNCTION_STR,
      args: [ value ],
      evaluate: terms => this.evaluate(FUNCTION_STR, terms),
    });
  }

  /**
   * Gets the group of the encoded string value of a term.
   * @param value - The group of the term
   * @param encode - The encoding, of an IRI or URI template
   * @returns the group of the encoded text, as an xsd:string literal
   */
  private groupOfEncodedText(value: number, encode: (stringValue: string) => string): number {
    return this.groupOfText(getKnownStringValue(), {
      functionName: encode === encodeForIri ? FUNCTION_MAPPING_IRI_SAFE : FUNCTION_URI_SAFE,
      args: [ this.groupOfStringValue(value) ],
      evaluate: ([ stringValue ]) => DF.literal(encode(stringValue.value)),
    });
  }

  /**
   * Gets the group of the value of a call that gives an xsd:string literal.
   * @param knownText - What that literal is known to be
   * @param call - The call
   * @returns the group
   */
  private groupOfText(knownText: KnownBinding, call: StableCall): number {
    const group = this.groupOfCall(call);
    this.assertKnownBindingOfGroup(group, knownText);
    return this.resolveGroup(group);
  }

  /**
   * Gets the group of a triple term.
   * @param positions - The groups of its subject, predicate and object
   * @returns the group
   */
  private groupOfTriple(positions: number[]): number {
    const [ subject, predicate, object ] = positions;
    return this.groupPinnedTo({ kind: 'triple', subject, predicate, object });
  }

  /**
   * Gets the group of the value that a pin says.
   * @param pin - The pin
   * @returns the group
   */
  private groupPinnedTo(pin: Pin): number {
    // Congruence merges it with the group that holds the value already, if any
    const group = this.createEmptyGroup();
    this.establish(this.setPin(group, pin));
    return this.resolveGroup(group);
  }

  /**
   * Gets the group of the value of a call on groups.
   * @param call - The call
   * @returns the group
   */
  private groupOfCall(call: StableCall): number {
    const known = this.calls.get(this.signatureOf(call));
    if (known !== undefined) {
      return this.resolveGroup(known.group);
    }
    const group = this.createEmptyGroup();
    this.establish(this.resolveAllConstraints(this.registerCall(call, group)));
    return this.resolveGroup(group);
  }

  /**
   * Gets the call that constructs the term of a shape from its parts.
   * @param shape - The shape
   * @returns the call
   */
  private callOfShape(shape: Shape): StableCall {
    return shape.kind === 'triple' ?
        {
          functionName: 'triple',
          args: [ shape.subject, shape.predicate, shape.object ],
          evaluate: terms => this.evaluate('triple', terms),
        } :
      callOfGenerator(shape.generator, shape.partTexts);
  }

  /**
   * Evaluates an operator on constants.
   * @param operator - The operator
   * @param terms - Its arguments
   * @returns the value, or `undefined` where it is an error or not known
   */
  private evaluate(operator: string, terms: RDF.Term[]): RDF.Term | undefined {
    const args = terms.map(term => this.c.AF.createTermExpression(term));
    return exprAsGroundedTerm(constantFoldOperator(this.c, operator, args, new Set()));
  }

  /**
   * Records whether a constraint could be established.
   * @param isEstablished - Whether it holds with what the set says already
   */
  private establish(isEstablished: boolean): void {
    this.contradictory ||= !isEstablished;
  }

  /**
   * Adds what the value of a group is known to be.
   * @param group - The group, which exists
   * @param knownBinding - What it is known to be, if anything
   */
  private assertKnownBindingOfGroup(group: number, knownBinding: KnownBinding | undefined): void {
    const term = getTermOfKnownBinding(knownBinding);
    if (term !== undefined) {
      this.establish(this.setTerm(group, term));
      return;
    }
    const entailed = this.learnKnownBinding(group, knownBinding);
    this.establish(entailed !== false && this.resolveAllConstraints(entailed));
  }

  /**
   * Records what the value of a group is known to be, unless something is known already that is no less precise.
   * @param group - The group, which exists
   * @param knownBinding - What it is known to be, if anything
   * @returns what this entails of the calls that read the group, or `false` if it is known to be something else
   */
  private learnKnownBinding(group: number, knownBinding: KnownBinding | undefined): GroupConstraint[] | false {
    const known = this.groupToKnownBinding[group];
    if (!knownBindingsMayBeEqual(known, knownBinding)) {
      return false;
    }
    if (knownBinding === undefined || (known !== undefined && getTermOfKnownBinding(knownBinding) === undefined)) {
      return [];
    }
    this.groupToKnownBinding[group] = knownBinding;
    return this.callsReading(group).flatMap(([ , { call, group: value }]) => this.entailedByCall(call, value));
  }

  /**
   * Records the group of the value of a call, which congruence equates with the group recorded for the same call.
   * @param call - The call
   * @param group - The group of its value
   * @returns the constraints that this entails
   */
  private registerCall(call: StableCall, group: number): GroupConstraint[] {
    const signature = this.signatureOf(call);
    const known = this.calls.get(signature);
    if (known !== undefined) {
      return [{ kind: 'unify', left: known.group, right: group }];
    }
    const resolvedCall = { ...call, args: call.args.map(arg => this.resolveGroup(arg)) };
    this.calls.set(signature, { call: resolvedCall, group });
    return this.entailedByCall(resolvedCall, group);
  }

  /**
   * Gets what a call entails of its value: the string value of an xsd:string literal is that literal, and a call on
   * constants is a constant.
   * @param call - The call, whose arguments are resolved
   * @param group - The group of its value
   * @returns the constraints that this entails
   */
  private entailedByCall(call: StableCall, group: number): GroupConstraint[] {
    const { functionName, args, evaluate } = call;
    if (functionName === FUNCTION_STR && isKnownStringLiteral(this.groupToKnownBinding[args[0]])) {
      return [{ kind: 'unify', left: args[0], right: group }];
    }
    const terms = args.map(arg => this.termOf(arg));
    const term = terms.every(argument => argument !== undefined) ? evaluate?.(terms) : undefined;
    return term === undefined ? [] : [{ kind: 'pin', group, pin: { kind: 'term', term }}];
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

  protected override entailedByPin(group: number, pin: Pin): GroupConstraint[] | false {
    if (pin.kind !== 'term') {
      return this.registerCall(this.callOfShape(pin), group);
    }
    const entailed = this.learnKnownBinding(group, getKnownBindingOfTerm(pin.term));
    return entailed !== false &&
      [ ...this.registerCall({ functionName: `constant ${termToString(pin.term)}`, args: []}, group), ...entailed ];
  }

  protected override entailedByMerge(oldGroup: number, newGroup: number): GroupConstraint[] | false {
    // The calls that read the old group read the new one from now on
    const movedCalls = this.callsReading(oldGroup);
    for (const [ signature ] of movedCalls) {
      this.calls.delete(signature);
    }
    const entailed = this.learnKnownBinding(newGroup, this.groupToKnownBinding[oldGroup]);
    delete this.groupToKnownBinding[oldGroup];
    return entailed !== false &&
      [ ...entailed, ...movedCalls.flatMap(([ , { call, group }]) => this.registerCall(call, group)) ];
  }

  protected override createGroup(value: string): number {
    const group = super.createGroup(value);
    this.bindingOrder.set(value, group);
    return group;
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
