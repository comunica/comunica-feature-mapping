import type { MappingSource } from '@comunica/utils-mapping';
import {
  booleanConstantOf,
  collectVariableNames,
  expressionsEqual,
  isMappingSource,
  isRdfVar,
  operationTransformer,
  readsSameRecords,
} from '@comunica/utils-mapping';
import { getOperationSource } from '@comunica/utils-query-operation';
import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';
import { matchPatternMappings } from 'rdf-terms';
import type { Atom, Bind, ConjunctiveQuery } from './ConjunctiveQuery';

/**
 * The term of one conjunctive query that each variable of another one maps to.
 */
type Homomorphism = ReadonlyMap<string, RDF.Term>;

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
 * as much of it: a quad pattern onto one that it matches, and a SOURCE onto one with its references, for the same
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
    const mappings = matchPatternMappings(target, atom, { returnMappings: true });
    return definedOnly(mappings && extend(homomorphism, mappings));
  }
  if (isMappingSource(atom) && isMappingSource(target) && readsSameRecords(atom, target)) {
    return mapReferences(atom, target, homomorphism);
  }
  return [];
}

/**
 * Give every extension of a homomorphism that maps the variables of a SOURCE onto those of another one over the same
 * records: its record variable onto the other one, and each of its references onto the same reference.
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
    target.recordVariable &&
    extend(homomorphism, { [mappingSource.recordVariable.value]: target.recordVariable }) :
    homomorphism;
  if (!withRecord) {
    return [];
  }
  return mapEach(
    mappingSource.references,
    target.references,
    ({ variable, reference }, targetReference, partial) => reference === targetReference.reference ?
      definedOnly(extend(partial, { [variable.value]: targetReference.variable })) :
        [],
    withRecord,
  );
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
    definedOnly(extend(homomorphism, { [bind.variable.value]: target.variable })) :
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
  const readBinds: Bind[] = [];
  // A bind is only read by the binds after it
  for (const bind of query.binds.toReversed()) {
    if (readNames.has(bind.variable.value)) {
      readBinds.unshift(bind);
      for (const name of collectVariableNames(operationTransformer, bind.expression)) {
        readNames.add(name);
      }
    }
  }
  return readBinds;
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
 * Extend a homomorphism with the terms that some variables map to.
 * @param homomorphism The homomorphism to extend.
 * @param mappings The term that each variable maps to, by name.
 * @return The extension, or undefined if the homomorphism maps one of the variables to another term.
 */
function extend(homomorphism: Homomorphism, mappings: Record<string, RDF.Term>): Homomorphism | undefined {
  const extended = new Map(homomorphism);
  for (const [ name, term ] of Object.entries(mappings)) {
    const image = extended.get(name);
    if (image && !image.equals(term)) {
      return undefined;
    }
    extended.set(name, term);
  }
  return extended;
}

/**
 * Give the homomorphism, if any, as the extensions of a mapping that has at most one.
 * @param homomorphism The homomorphism, or a falsy value for none.
 * @return The homomorphisms.
 */
function definedOnly(homomorphism: Homomorphism | false | undefined): Homomorphism[] {
  return homomorphism ? [ homomorphism ] : [];
}
