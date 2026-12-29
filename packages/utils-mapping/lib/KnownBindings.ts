import { Algebra, algebraUtils, isKnownOperation, isKnownSubType } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';
import type { Algebra as SparqlAlgebra } from '@traqula/algebra-transformations-1-2';
import { termToUniqueKey } from 'rdf-string';
import { getReferenceFacts, isMappingSource } from './Algebra';
import { isOuterVariable } from './cpVars/existenceScopes';
import { isVariableExpression } from './cpVars/expressionHelpers';
import { datatypeString, DF } from './cpVars/rdfDatatypes';
import type { TransformationContext } from './cpVars/transformContext';
import { termIsStaticTerm } from './cpVars/typeGuards';
import { isWellTyped } from './LexicalSpace';
import type { TermGenerator } from './TermGenerators';
import { getGeneratedTermKind, getTermGenerator } from './TermGenerators';
import type { Word } from './WordEquations';
import { wordsMayBeEqual } from './WordEquations';

/**
 * Terms of one kind whose string values are words, such as the IRIs of a template or the literals of a reference.
 */
export interface WordTerms {
  /** A term of the kind with the empty string as value: an IRI, or a literal of a datatype or language. */
  termKind: RDF.NamedNode | RDF.Literal;
  /** Words of which the string value of every term is one. */
  words: Word[];
}

/**
 * What a variable or an expression is known to be bound to: IRIs or literals, by the words of each kind, or one
 * constant term of another term type.
 */
export type KnownBinding = WordTerms[] | { term: RDF.Term };

/**
 * Get what a term is known to be.
 * @param term A term.
 * @return The word of an IRI or literal, the term itself if it is another term without variables, or else undefined.
 */
export function getKnownBindingOfTerm(term: RDF.Term): KnownBinding | undefined {
  if (!termIsStaticTerm(term)) {
    return undefined;
  }
  return term.termType === 'NamedNode' || term.termType === 'Literal' ?
      [{ termKind: withStringValue(term, ''), words: [[ term.value ]]}] :
      { term };
}

/**
 * Get what an expression is known to give: the term without variables that it is, the terms of a call of `to-iri`,
 * `to-literal` or `to-langstr`, or the xsd:string literals of a STR.
 * @param expression An expression.
 * @return What it gives, or undefined if nothing is known.
 */
export function getKnownBinding(expression: Algebra.Expression): KnownBinding | undefined {
  if (isKnownSubType(expression, Algebra.ExpressionTypes.TERM)) {
    return getKnownBindingOfTerm(expression.term);
  }
  if (isKnownSubType(expression, Algebra.ExpressionTypes.OPERATOR) && expression.operator === 'str') {
    return getKnownStringValue(getKnownBinding(expression.args[0]));
  }
  // Comunica types its expressions more loosely than the SPARQL algebra that term generators read
  const generator = getTermGenerator(<SparqlAlgebra.Expression> expression);
  return generator && getKnownBindingOfGenerator(generator);
}

/**
 * Get what a term generator is known to give.
 * @param generator The term generator.
 * @return The words of its IRIs or literals, or undefined if it gives no valid ones.
 */
export function getKnownBindingOfGenerator(generator: TermGenerator): KnownBinding | undefined {
  const termKind = getGeneratedTermKind(generator);
  if (!termKind) {
    return undefined;
  }
  // ASSUMPTION: each varying part, such as a nested call, is a variable of its own, also where two parts
  // reference the same value, and the encoding of a referenced value is ignored. Both only add words that the call may
  // give, which keeps an answer of wordsMayBeEqual that they are never equal sound.
  const word = generator.parts.map(part => typeof part === 'string' ? part : undefined);
  // `to-iri` gives its value, or its base IRI followed by its value if that is no absolute IRI by itself
  const words = generator.kind === 'iri' ? [ word, [ generator.baseIri, ...word ]] : [ word ];
  return [{ termKind, words }];
}

/**
 * Get what the string value of a value is known to be, as an xsd:string literal.
 * @param knownBinding What the value is known to be bound to, if anything.
 * @return The words of the IRI or literal that the value is, or any word.
 */
export function getKnownStringValue(knownBinding?: KnownBinding): KnownBinding {
  const words = knownBinding && !('term' in knownBinding) ?
    knownBinding.flatMap(terms => terms.words) :
      [[ undefined ]];
  return [{ termKind: DF.literal('', datatypeString), words: withoutDuplicates(words) }];
}

/**
 * Get what a value is known to be that is one of some values: the term they all are, or else all of their words per
 * kind.
 * @param knownBindings What each of the values is known to be, if anything.
 * @return What the value is known to be, or undefined if nothing is known.
 */
export function unionKnownBindings(knownBindings: (KnownBinding | undefined)[]): KnownBinding | undefined {
  const [ first, ...others ] = knownBindings;
  if (!first || others.length === 0) {
    return first;
  }
  if ('term' in first) {
    return others.every(other => other && 'term' in other && other.term.equals(first.term)) ? first : undefined;
  }
  if (!others.every((other): other is WordTerms[] => other !== undefined && !('term' in other))) {
    return undefined;
  }
  const termsPerKind = new Map<string, WordTerms>();
  for (const { termKind, words } of [ first, ...others ].flat()) {
    const kind = termToUniqueKey(termKind);
    const terms = termsPerKind.get(kind) ?? { termKind, words: []};
    for (const word of words) {
      terms.words.push(word);
    }
    termsPerKind.set(kind, terms);
  }
  return [ ...termsPerKind.values() ].map(({ termKind, words }) => ({ termKind, words: withoutDuplicates(words) }));
}

/**
 * Get the different words of some words.
 * @param words The words.
 * @return Each word once.
 */
function withoutDuplicates(words: Word[]): Word[] {
  return [ ...new Map(words.map(word => [ JSON.stringify(word), word ])).values() ];
}

/**
 * Get the one term that a known binding is, the inverse of {@link getKnownBindingOfTerm}.
 * @param knownBinding What a value is known to be bound to, if anything.
 * @return The term, or undefined if the binding may be several terms.
 */
export function getTermOfKnownBinding(knownBinding: KnownBinding | undefined): RDF.Term | undefined {
  if (!knownBinding || 'term' in knownBinding) {
    return knownBinding?.term;
  }
  if (knownBinding.length !== 1) {
    return undefined;
  }
  // A constant is a word without variables, which a union repeats for every value that is it
  const [{ termKind, words }] = knownBinding;
  const values = new Set(words.map(word => getConstantOfWord(word)));
  const [ value ] = values;
  return values.size === 1 && value !== undefined ? withStringValue(termKind, value) : undefined;
}

/**
 * Get the terms with a given string value that a value may be.
 * @param knownBinding What the value is known to be bound to, if anything.
 * @param stringValue The string value.
 * @return The term of each kind that admits the string value, or undefined if nothing is known.
 */
export function getTermsWithStringValue(
  knownBinding: KnownBinding | undefined,
  stringValue: string,
): RDF.Term[] | undefined {
  if (!knownBinding) {
    return undefined;
  }
  // A blank node or triple term has no string value
  if ('term' in knownBinding) {
    return [];
  }
  return knownBinding
    .filter(({ termKind, words }) => words.some(word => wordsMayBeEqual(word, [ stringValue ]) &&
      // References and term generators only give well-typed literals, unlike the constants of a query
      (!word.includes(undefined) || termKind.termType === 'NamedNode' ||
        isWellTyped(stringValue, termKind.datatype.value))))
    .map(({ termKind }) => withStringValue(termKind, stringValue));
}

/**
 * Check if one thing that a value is known to be says more than another: it is one term, or of fewer kinds. This is a
 * strict order, so a value that is only told more never goes back and forth.
 * @param knownBinding What the value is known to be bound to.
 * @param other What it is known to be bound to too.
 * @return If it says more.
 */
export function isMorePrecise(knownBinding: KnownBinding, other: KnownBinding): boolean {
  const countKinds = (binding: KnownBinding): number =>
    getTermOfKnownBinding(binding) === undefined ? (<WordTerms[]> binding).length : 0;
  return countKinds(knownBinding) < countKinds(other);
}

/** The operations whose solutions are some of those of their input. */
const TYPES_OF_INPUT_SOLUTIONS = new Set<string>([
  Algebra.Types.FILTER,
  Algebra.Types.DISTINCT,
  Algebra.Types.REDUCED,
  Algebra.Types.ORDER_BY,
  Algebra.Types.SLICE,
]);

/** The operations whose solutions only bind what a solution of one of their operands binds. */
const TYPES_OF_OPERAND_SOLUTIONS = new Set<string>([
  Algebra.Types.JOIN,
  Algebra.Types.LEFT_JOIN,
  Algebra.Types.UNION,
]);

/** What {@link getKnownBindings} reads of a {@link TransformationContext}. */
export type KnownBindingsContext = Pick<TransformationContext, 'existenceScope' | 'knownBindingsCache'>;

/**
 * Get what an operation binds its variables to, as far as a naive walk finds from it to the BINDs, VALUES and mapping
 * sources below it.
 * @param operation An operation.
 * @param c The context, if any, which caches the walk per operation and existence scope: nothing is known of the
 *   variables of the solution that an EXISTS is evaluated for, as a BIND of one, or a union branch without it, leaves
 *   it its value.
 * @return What it binds each of those variables to, if it binds them at all.
 */
export function getKnownBindings(
  operation: Algebra.Operation,
  c?: KnownBindingsContext,
): ReadonlyMap<string, KnownBinding> {
  const context: KnownBindingsContext = c ?? { knownBindingsCache: new WeakMap() };
  const { existenceScope, knownBindingsCache } = context;
  let cached = knownBindingsCache.get(operation);
  if (!cached || cached.existenceScope !== existenceScope) {
    const knownBindings = new Map([ ...readKnownBindings(operation, context) ]
      .filter((entry): entry is [ string, KnownBinding ] =>
        entry[1] !== undefined && !isOuterVariable(existenceScope, entry[0])));
    cached = { knownBindings, existenceScope };
    knownBindingsCache.set(operation, cached);
  }
  return cached.knownBindings;
}

/**
 * Get what an expression is known to give over the solutions of an operation.
 * @param expression An expression.
 * @param input The operation, which binds the variables of the expression.
 * @param c The context, as for {@link getKnownBindings}.
 * @return What it gives, if it gives a value at all, or undefined if nothing is known.
 */
export function getKnownBindingOver(
  expression: Algebra.Expression,
  input: Algebra.Operation,
  c?: KnownBindingsContext,
): KnownBinding | undefined {
  // Comunica types its expressions more loosely than the SPARQL algebra
  const sparqlExpression = <SparqlAlgebra.Expression> expression;
  return isVariableExpression(sparqlExpression) ?
    getKnownBindings(input, c).get(sparqlExpression.term.value) :
    getKnownBinding(expression);
}

/**
 * Read what an operation binds its variables to, one step of the walk of {@link getKnownBindings}.
 * @param operation An operation.
 * @param c The context, with what the operations below it bind.
 * @return What it binds each of those variables to, if it binds them at all, or undefined if nothing is known.
 */
function readKnownBindings(
  operation: Algebra.Operation,
  c: KnownBindingsContext,
): ReadonlyMap<string, KnownBinding | undefined> {
  if (TYPES_OF_INPUT_SOLUTIONS.has(operation.type)) {
    return getKnownBindings((<Algebra.Single> operation).input, c);
  }
  if (isKnownOperation(operation, Algebra.Types.PROJECT)) {
    const projected = new Set(operation.variables.map(variable => variable.value));
    return new Map([ ...getKnownBindings(operation.input, c) ].filter(([ name ]) => projected.has(name)));
  }
  if (isKnownOperation(operation, Algebra.Types.EXTEND)) {
    // The variable of a BIND is not in scope of its input, so its input can not bind it otherwise, and a copy binds
    // it to what the copied variable is bound to
    return new Map<string, KnownBinding | undefined>(getKnownBindings(operation.input, c))
      .set(operation.variable.value, getKnownBindingOver(operation.expression, operation.input, c));
  }
  if (TYPES_OF_OPERAND_SOLUTIONS.has(operation.type)) {
    return getKnownBindingsOfOperands((<Algebra.Multi> operation).input, c);
  }
  if (isKnownOperation(operation, Algebra.Types.VALUES)) {
    // A row that leaves a variable out does not bind it
    return new Map(operation.variables.map(({ value: name }) => [ name, unionKnownBindings(operation.bindings
      .map(row => row[name])
      .filter(term => term !== undefined)
      .map(term => getKnownBindingOfTerm(term))) ]));
  }
  if (isMappingSource(operation)) {
    // The values of a reference are literals of its natural datatypes, which its reference formulation declares
    return new Map(operation.references.map(({ variable, reference }) => [
      variable.value,
      getReferenceFacts(operation, reference).naturalDatatypes
        ?.map(datatype => ({ termKind: DF.literal('', DF.namedNode(datatype)), words: [[ undefined ]]})),
    ]));
  }
  return new Map();
}

/**
 * Get what a join, OPTIONAL or union binds its variables to: a solution takes the binding of each variable from an
 * operand that binds it, so a variable is only kept if every operand that mentions it binds it to something known.
 * @param operands The operands of the join, OPTIONAL or union.
 * @param c The context, with what the operands bind.
 * @return For each variable that an operand knows, the union of what the operands bind it to.
 */
function getKnownBindingsOfOperands(
  operands: Algebra.Operation[],
  c: KnownBindingsContext,
): Map<string, KnownBinding | undefined> {
  const knownBindingsPerOperand = operands.map(operand => getKnownBindings(operand, c));
  if (knownBindingsPerOperand.every(knownBindings => knownBindings.size === 0)) {
    return new Map();
  }
  const variablesPerOperand = operands.map(operand => algebraUtils.getVariableNames(operand));
  const names = new Set(knownBindingsPerOperand.flatMap(knownBindings => [ ...knownBindings.keys() ]));
  return new Map([ ...names ].map(name => [ name, unionKnownBindings(knownBindingsPerOperand
    .filter((_, index) => variablesPerOperand[index].has(name))
    .map(knownBindings => knownBindings.get(name))) ]));
}

/**
 * Check if a value is known to be an xsd:string literal, whose string value is the literal itself.
 * @param knownBinding What the value is known to be bound to, if anything.
 * @return If every term it may be is an xsd:string literal.
 */
export function isKnownStringLiteral(knownBinding: KnownBinding | undefined): boolean {
  return knownBinding !== undefined && !('term' in knownBinding) &&
    knownBinding.every(({ termKind }) => termKind.equals(DF.literal('', datatypeString)));
}

/**
 * Check if two values may be the same term, by what they are known to be bound to.
 * @param left What one value is known to be bound to, if anything.
 * @param right What another value is known to be bound to, if anything.
 * @return False if both are known, and never the same term; true otherwise.
 */
export function knownBindingsMayBeEqual(left: KnownBinding | undefined, right: KnownBinding | undefined): boolean {
  if (!left || !right) {
    return true;
  }
  if ('term' in left || 'term' in right) {
    // A constant that is no IRI or literal is only the same as itself
    return 'term' in left && 'term' in right && left.term.equals(right.term);
  }
  // ASSUMPTION: the words over-approximate the string values (see getKnownBinding and wordsMayBeEqual), so only their
  // answer that two words are never equal is acted on.
  return left.some(leftTerms => right.some(rightTerms => leftTerms.termKind.equals(rightTerms.termKind) &&
    someWordsMayBeEqual(leftTerms.words, rightTerms.words)));
}

/**
 * Check if one of some words may be the same string as one of some other words, by {@link wordsMayBeEqual}.
 * @param left Some words.
 * @param right Other words.
 * @return If a word of one side may be equal to a word of the other.
 */
function someWordsMayBeEqual(left: Word[], right: Word[]): boolean {
  const [ fewer, more ] = left.length < right.length ? [ left, right ] : [ right, left ];
  // Constants are looked up instead of compared one by one, as each of two VALUES may hold thousands of them
  const constants = new Set(fewer.map(word => getConstantOfWord(word)));
  const wordsWithVariables = fewer.filter(word => getConstantOfWord(word) === undefined);
  return more.some((word) => {
    const constant = getConstantOfWord(word);
    return constant === undefined ?
      fewer.some(other => wordsMayBeEqual(word, other)) :
      constants.has(constant) || wordsWithVariables.some(other => wordsMayBeEqual(word, other));
  });
}

/**
 * Get the string that a word without variables is.
 * @param word The word.
 * @return The string, or undefined if the word has a variable.
 */
function getConstantOfWord(word: Word): string | undefined {
  return word.includes(undefined) ? undefined : word.join('');
}

/**
 * Get the term of the same kind as an IRI or literal with another string value.
 * @param term The IRI or literal.
 * @param value The string value.
 * @return The term with that value, and the datatype, language and direction of the literal.
 */
function withStringValue(term: RDF.NamedNode | RDF.Literal, value: string): RDF.NamedNode | RDF.Literal {
  if (term.termType === 'NamedNode') {
    return DF.namedNode(value);
  }
  return DF.literal(value, term.language ? { language: term.language, direction: term.direction } : term.datatype);
}
