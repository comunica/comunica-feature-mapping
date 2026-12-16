import type { Algebra, AlgebraFactory } from '@comunica/utils-algebra';
import { termIsStaticTerm, wordsMayBeEqual } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { TRIPLE_TERM_NAMES } from 'rdf-terms';
import type { BodyValue, KnownBinding } from './BodyValue';
import { createCall, hasVariables, isTerm, toExpression } from './BodyValue';

/**
 * Unifies the terms of a quad pattern with the values that a renamed view definition generates at their positions.
 * It collects what makes them the same: conditions on the solutions of the body,
 * and the values of the pattern variables that the body does not bind.
 * It knows what the body binds some variables to, so that it finds values that are never the same, also where a pattern
 * variable occurs twice: `?x ?p ?x` never matches a head whose subject is `ex:a` and whose object is a template that
 * never gives `ex:a`.
 * @example pattern `?s ?p ?s` over renamed head `?s ex:name ?view0`:
 *   the condition `sameTerm(?s, ?view0)`, and `ex:name` as the value of `?p`.
 */
export class HeadUnification {
  /**
   * The conditions under which a solution of the body generates the unified values.
   */
  public readonly conditions: Algebra.Expression[] = [];
  /**
   * The pattern variables that the body does not bind, each with the expression of its value.
   */
  public readonly binds: [RDF.Variable, Algebra.Expression][] = [];
  /**
   * The value of each pattern variable so far.
   */
  private readonly patternVariableValues = new Map<string, BodyValue>();
  /**
   * Every value that each pattern variable is unified with so far, which all have to be the same term.
   */
  private readonly patternVariableGroups = new Map<string, BodyValue[]>();

  /**
   * @param bodyVariables The pattern variables that the renamed body binds, which are their own value.
   * @param algebraFactory The factory to create expressions with.
   * @param knownBindings What the renamed body binds some of its variables to, by their new names.
   */
  public constructor(
    bodyVariables: RDF.Variable[],
    private readonly algebraFactory: AlgebraFactory,
    private readonly knownBindings: ReadonlyMap<string, KnownBinding>,
  ) {
    for (const variable of bodyVariables) {
      // We register that value of our pattern vars that come straight from the body; they are themselves.
      this.patternVariableValues.set(variable.value, variable);
      this.patternVariableGroups.set(variable.value, [ variable ]);
    }
  }

  /**
   * Unify a term of the pattern with the value of the renamed body at its position.
   * @param patternTerm A term of the pattern.
   * @param value The value at the same position: a term of the renamed head, or a part of a triple term.
   * @return False if they can not be the same in any solution.
   */
  public unify(patternTerm: RDF.Term, value: BodyValue): boolean {
    if (patternTerm.termType === 'Variable') {
      // We will need to assign the pattern variable to something coming from the body.
      return this.unifyVariable(patternTerm, value);
    }
    if (patternTerm.termType === 'Quad' && hasVariables(patternTerm)) {
      // A non-static quad -> each position should be unified, the value should be 'opened'
      return this.unifyTripleTerm(patternTerm, value);
    }
    return this.requireSame(patternTerm, value);
  }

  /**
   * Unify a variable of the pattern with a value: its value from now on, which must be the same as its value so far.
   * @param variable A variable of the pattern.
   * @param value The value at the same position.
   * @return False if the variable has a value that can not be the same in any solution.
   */
  private unifyVariable(variable: RDF.Variable, value: BodyValue): boolean {
    const previousValue = this.patternVariableValues.get(variable.value);
    const group = this.patternVariableGroups.get(variable.value) ?? [];
    this.patternVariableGroups.set(variable.value, [ ...group, value ]);
    if (previousValue) {
      // The values of a variable are one group: each has to be the same as every other one, not only as the first,
      // which the condition below requires
      if (!group.every(member => this.mayBindSame(member, value))) {
        return false;
      }
      // Pattern has been asserted, and whatever the head is, it should equal this.
      return this.requireSame(previousValue, value);
    }
    this.patternVariableValues.set(variable.value, value);
    this.binds.push([ variable, toExpression(this.algebraFactory, value) ]);
    return true;
  }

  /**
   * Unify a triple term of the pattern that has variables with a value, part by part.
   * @param tripleTerm A triple term of the pattern.
   * @param value The value at the same position.
   * @return False if the value is no triple term, or has a part that can not be the same in any solution.
   */
  private unifyTripleTerm(tripleTerm: RDF.BaseQuad, value: BodyValue): boolean {
    if (isTerm(value) && value.termType === 'Quad') {
      return TRIPLE_TERM_NAMES.every(position => this.unify(tripleTerm[position], value[position]));
    }
    if (isTerm(value) && value.termType !== 'Variable') {
      return false;
    }
    // A variable that the body binds to an IRI or to another constant is never a triple term
    const binding = this.knownBindingOf(value);
    if (binding && ('iriWords' in binding || binding.term.termType !== 'Quad')) {
      return false;
    }
    // A value that may be a triple term is taken apart in the body
    this.conditions.push(createCall(this.algebraFactory, 'istriple', [ value ]));
    return TRIPLE_TERM_NAMES.every(position =>
      this.unify(tripleTerm[position], createCall(this.algebraFactory, position, [ value ])));
  }

  /**
   * Require two values of the renamed body to be the same term.
   * @param left A value.
   * @param right Another value.
   * @return False if they are different constants, or triple terms with a part that is,
   *   or if what the body binds them to is never the same.
   */
  private requireSame(left: BodyValue, right: BodyValue): boolean {
    if (isTerm(left) && isTerm(right)) {
      if (left.equals(right)) {
        return true;
      }
      if (left.termType === 'Quad' && right.termType === 'Quad') {
        return TRIPLE_TERM_NAMES.every(position => this.requireSame(left[position], right[position]));
      }
      // Neither is a variable: they are different constants, of which at most one is a triple term
      if (left.termType !== 'Variable' && right.termType !== 'Variable') {
        return false;
      }
    }
    if (!this.mayBindSame(left, right)) {
      return false;
    }
    // What a variable or an expression is, is only known per solution
    this.conditions.push(createCall(this.algebraFactory, 'sameterm', [ left, right ]));
    return true;
  }

  /**
   * Check if two values may be the same term, by what the body binds them to.
   * @param left A value.
   * @param right Another value.
   * @return False if both are known, and never the same; true otherwise.
   */
  private mayBindSame(left: BodyValue, right: BodyValue): boolean {
    const leftBinding = this.knownBindingOf(left);
    const rightBinding = this.knownBindingOf(right);
    if (!leftBinding || !rightBinding) {
      return true;
    }
    if ('term' in leftBinding && 'term' in rightBinding) {
      return leftBinding.term.equals(rightBinding.term);
    }
    // ASSUMPTION: the words over-approximate the IRIs that a template gives, and every variable of a word is one of its
    // own (see getIriWords and wordsMayBeEqual), so only their answer that two words are never equal is acted on.
    const leftWords = 'term' in leftBinding ? wordsOf(leftBinding.term) : leftBinding.iriWords;
    const rightWords = 'term' in rightBinding ? wordsOf(rightBinding.term) : rightBinding.iriWords;
    return leftWords.some(leftWord => rightWords.some(rightWord => wordsMayBeEqual(leftWord, rightWord)));
  }

  /**
   * Get what is known of the term that a value is: itself if it is a term without variables, or what the body binds it
   * to if it is a variable of the body.
   * @param value A value.
   * @return What it is known to be bound to, or undefined if nothing is known.
   */
  private knownBindingOf(value: BodyValue): KnownBinding | undefined {
    if (!isTerm(value)) {
      return undefined;
    }
    if (value.termType === 'Variable') {
      return this.knownBindings.get(value.value);
    }
    return termIsStaticTerm(value) ? { term: value } : undefined;
  }
}

/**
 * Get the words of a constant, compared with the words of IRIs.
 * @param term A constant.
 * @return The word of an IRI, or no words for any other term, which is never an IRI.
 */
function wordsOf(term: RDF.Term): string[][] {
  return term.termType === 'NamedNode' ? [[ term.value ]] : [];
}
