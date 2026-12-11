import type { MappingSource } from '@comunica/utils-mapping';
import {
  booleanConstantOf,
  collectVariableNames,
  expressionsEqual,
  isMappingSource,
  isRdfVar,
  operationTransformer,
} from '@comunica/utils-mapping';
import { getOperationSource } from '@comunica/utils-query-operation';
import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';
import type { Atom, Bind, ConjunctiveQuery } from './ConjunctiveQuery';

/**
 * The term of one conjunctive query that each variable of another one maps to.
 */
type Homomorphism = ReadonlyMap<string, RDF.Term>;

/**
 * The positions of a quad pattern, and of a triple term.
 */
const QUAD_POSITIONS = <const> [ 'subject', 'predicate', 'object', 'graph' ];

/**
 * Check if every solution of a conjunctive query is a solution of another one, both restricted to some variables:
 * a homomorphism that keeps those variables maps the atoms, binds and conditions of the other one into it.
 * @param containedQuery The conjunctive query whose solutions are checked.
 * @param containingQuery The conjunctive query that should have them.
 * @param distinguishedVariables The variables that the solutions are restricted to.
 * @return If such a homomorphism exists.
 */
export function isContainedIn(
  containedQuery: ConjunctiveQuery,
  containingQuery: ConjunctiveQuery,
  distinguishedVariables: RDF.Variable[],
): boolean {
  const identity: Homomorphism = new Map(distinguishedVariables.map(variable => [ variable.value, variable ]));
  const binds = bindsReadFor(containingQuery, distinguishedVariables);
  for (const atomMapping of mapEach(containingQuery.atoms, containedQuery.atoms, mapAtom, identity)) {
    for (const mapping of mapEach(binds, containedQuery.binds, mapBind, atomMapping)) {
      if (containingQuery.conditions.every(condition => isEntailed(condition, mapping, containedQuery.conditions))) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Extend a homomorphism so that it maps each of some elements onto one of some targets.
 * @param elements The elements to map.
 * @param targets The elements to map onto.
 * @param mapOne Gives every extension of a homomorphism that maps an element onto a target.
 * @param homomorphism The homomorphism to extend.
 * @return Every extension, lazily.
 */
function* mapEach<T>(
  elements: T[],
  targets: T[],
  mapOne: (element: T, target: T, homomorphism: Homomorphism) => Iterable<Homomorphism>,
  homomorphism: Homomorphism,
): Generator<Homomorphism> {
  if (elements.length === 0) {
    yield homomorphism;
    return;
  }
  const [ element, ...rest ] = elements;
  for (const target of targets) {
    for (const extended of mapOne(element, target, homomorphism)) {
      yield* mapEach(rest, targets, mapOne, extended);
    }
  }
}

/**
 * Give every extension of a homomorphism that maps an atom onto an atom that reads the same data and binds at least
 * as much of it: a quad pattern onto one that it matches, and a SOURCE onto one with the same references for the same
 * record.
 * @param atom The atom to map.
 * @param target The atom to map it onto.
 * @param homomorphism The homomorphism to extend.
 * @return The extensions.
 */
function mapAtom(atom: Atom, target: Atom, homomorphism: Homomorphism): Iterable<Homomorphism> {
  if (getOperationSource(atom) !== getOperationSource(target)) {
    return [];
  }
  if (atom.type === Algebra.Types.PATTERN && target.type === Algebra.Types.PATTERN) {
    return definedOnly(unifyQuads(atom, target, homomorphism));
  }
  if (isMappingSource(atom) && isMappingSource(target) && readsSameLogicalSource(atom, target)) {
    return mapReferences(atom, target, homomorphism);
  }
  return [];
}

/**
 * Give every extension of a homomorphism that maps the variables of a SOURCE onto those of another one over the same
 * logical source: its record variable onto the other one, and each of its references onto the same reference.
 * @param mappingSource The SOURCE to map.
 * @param target The SOURCE to map it onto.
 * @param homomorphism The homomorphism to extend.
 * @return The extensions.
 */
function mapReferences(
  mappingSource: MappingSource,
  target: MappingSource,
  homomorphism: Homomorphism,
): Iterable<Homomorphism> {
  // The position of a record is only known to an operation that binds it
  const withRecord = mappingSource.recordVariable ?
    target.recordVariable && unifyTerm(mappingSource.recordVariable, target.recordVariable, homomorphism) :
    homomorphism;
  if (!withRecord) {
    return [];
  }
  return mapEach(
    mappingSource.references,
    target.references,
    (reference, targetReference, partial) => reference.reference === targetReference.reference ?
      definedOnly(unifyTerm(reference.variable, targetReference.variable, partial)) :
        [],
    withRecord,
  );
}

/**
 * Check if two SOURCE operations read the same records.
 * @param mappingSource A SOURCE operation.
 * @param other Another SOURCE operation.
 * @return If they have the same logical source, read in the same context.
 */
function readsSameLogicalSource(mappingSource: MappingSource, other: MappingSource): boolean {
  return mappingSource.sourceUrl === other.sourceUrl &&
    mappingSource.referenceFormulation === other.referenceFormulation &&
    mappingSource.iterator === other.iterator &&
    mappingSource.metadata?.sourceContext === other.metadata?.sourceContext;
}

/**
 * Give the extension of a homomorphism that maps a bind onto another one with the same expression, as mapped.
 * @param bind The bind to map.
 * @param target The bind to map it onto.
 * @param homomorphism The homomorphism to extend, which maps the variables of the expression already.
 * @return The extension, if any.
 */
function mapBind(bind: Bind, target: Bind, homomorphism: Homomorphism): Iterable<Homomorphism> {
  return expressionsEqual(substitute(bind.expression, homomorphism), target.expression) ?
    definedOnly(unifyTerm(bind.variable, target.variable, homomorphism)) :
      [];
}

/**
 * Check if the conditions of a conjunctive query entail a condition of another one.
 * @param condition The condition.
 * @param homomorphism Maps the variables of the condition into the conjunctive query.
 * @param conditions The conditions of the conjunctive query.
 * @return If the condition is true, or one of the conditions once mapped.
 */
function isEntailed(condition: Algebra.Expression, homomorphism: Homomorphism, conditions: Algebra.Expression[]):
boolean {
  const mapped = substitute(condition, homomorphism);
  return booleanConstantOf(mapped) === true || conditions.some(other => expressionsEqual(mapped, other));
}

/**
 * Get the binds of a conjunctive query whose variables are distinguished, or read by its conditions or by such binds.
 * Another bind gives a variable that nothing reads, so leaving it out keeps the solutions on the distinguished ones.
 * @param query The conjunctive query.
 * @param distinguishedVariables The variables its solutions are restricted to.
 * @return The binds, in evaluation order.
 */
function bindsReadFor(query: ConjunctiveQuery, distinguishedVariables: RDF.Variable[]): Bind[] {
  const readNames = new Set([
    ...distinguishedVariables.map(variable => variable.value),
    ...query.conditions.flatMap(condition => [ ...collectVariableNames(operationTransformer, condition) ]),
  ]);
  // A bind is only read by the binds after it
  return query.binds.toReversed().filter((bind) => {
    if (!readNames.has(bind.variable.value)) {
      return false;
    }
    for (const name of collectVariableNames(operationTransformer, bind.expression)) {
      readNames.add(name);
    }
    return true;
  }).toReversed();
}

/**
 * Write the terms that a homomorphism maps variables to into an expression.
 * @param expression The expression of a bind or condition, whose variables the atoms and earlier binds map.
 * @param homomorphism The homomorphism.
 * @return The mapped expression.
 */
function substitute(expression: Algebra.Expression, homomorphism: Homomorphism): Algebra.Expression {
  return <Algebra.Expression> operationTransformer.transformObject(
    expression,
    object => isRdfVar(object) ? <RDF.Term> homomorphism.get(object.value) : object,
  );
}

/**
 * Extend a homomorphism to map a term onto another one: a variable onto any term, and any other term onto itself.
 * @param term The term to map.
 * @param target The term to map it onto.
 * @param homomorphism The homomorphism to extend.
 * @return The extension, or undefined if there is none.
 */
function unifyTerm(term: RDF.Term, target: RDF.Term, homomorphism: Homomorphism): Homomorphism | undefined {
  if (term.termType === 'Variable') {
    const image = homomorphism.get(term.value);
    if (image) {
      return image.equals(target) ? homomorphism : undefined;
    }
    return new Map(homomorphism).set(term.value, target);
  }
  if (term.termType === 'Quad' && target.termType === 'Quad') {
    return unifyQuads(term, target, homomorphism);
  }
  return term.equals(target) ? homomorphism : undefined;
}

/**
 * Extend a homomorphism to map each term of a quad pattern or triple term onto that of another one.
 * @param quad The quad pattern or triple term to map.
 * @param target The one to map it onto.
 * @param homomorphism The homomorphism to extend.
 * @return The extension, or undefined if there is none.
 */
function unifyQuads(
  quad: Pick<RDF.BaseQuad, typeof QUAD_POSITIONS[number]>,
  target: Pick<RDF.BaseQuad, typeof QUAD_POSITIONS[number]>,
  homomorphism: Homomorphism,
): Homomorphism | undefined {
  return QUAD_POSITIONS.reduce<Homomorphism | undefined>(
    (partial, position) => partial && unifyTerm(quad[position], target[position], partial),
    homomorphism,
  );
}

/**
 * Give the homomorphism, if any, as the extensions of a mapping that has at most one.
 * @param homomorphism The homomorphism, or undefined.
 * @return The homomorphisms.
 */
function definedOnly(homomorphism: Homomorphism | undefined): Homomorphism[] {
  return homomorphism ? [ homomorphism ] : [];
}
