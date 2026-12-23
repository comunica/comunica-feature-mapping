import type { BindingClusterSet, MappingSource } from '@comunica/utils-mapping';
import {
  isMappingSource,
  readsSameRecords,
  termTrue,
  triplePositions,
} from '@comunica/utils-mapping';
import { getOperationSource } from '@comunica/utils-query-operation';
import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';
import { QUAD_TERM_NAMES } from 'rdf-terms';
import type { Atom, ConjunctiveQuery } from './ConjunctiveQuery';

/**
 * The group of one conjunctive query that each variable of another one maps onto: its image.
 */
type Homomorphism = ReadonlyMap<string, number>;

/**
 * Gives every extension of a homomorphism that maps an element onto a target.
 */
type MapOne<T> = (element: T, target: T, homomorphism: Homomorphism) => Iterable<Homomorphism>;

/**
 * The most pairs of atoms that one search for a homomorphism maps, as the search is exponential in the atoms: past it,
 * the search finds none.
 */
const MAX_EXTENSIONS = 1_000;

/**
 * Find a homomorphism that maps the atoms, binds and conditions of a conjunctive query into another one, and keeps some
 * variables. Each solution of the other one, which binds the variables of a group to the same term, then gives a
 * solution of the conjunctive query.
 * @param query The conjunctive query to map.
 * @param target The conjunctive query to map it into, whose groups are extended with the values of the mapped binds and
 *   conditions.
 * @param distinguishedNames The variables that the homomorphism keeps, which it maps onto their own groups in the
 *   target.
 * @return The homomorphism, or undefined if the search finds none.
 */
export function findHomomorphism(
  query: ConjunctiveQuery,
  target: ConjunctiveQuery,
  distinguishedNames: Iterable<string>,
): Homomorphism | undefined {
  const { groups } = target;
  const distinguishedMapping = new Map([ ...distinguishedNames ].map(name => [ name, groups.getGroup(name) ]));
  // The target entails its own conditions, and what is always true
  const entailedGroups = new Set([
    groups.getGroupOfTerm(termTrue),
    ...target.conditions.map(condition => groups.getGroupOfExpression(condition)),
  ]);
  const boundExpressions = new Map(query.binds.map(({ variable, expression }) => [ variable.value, expression ]));

  // The search is only exponential in the atoms
  let remainingExtensions = MAX_EXTENSIONS;
  const mapAtomWithinLimit: MapOne<Atom> = (atom, targetAtom, homomorphism) =>
    remainingExtensions-- > 0 ? mapAtom(groups, atom, targetAtom, homomorphism) : [];
  for (const atomMapping of mapEach(query.atoms, target.atoms, mapAtomWithinLimit, distinguishedMapping)) {
    // Most mappings of the atoms fail on a condition, so the variable of a bind is only mapped once it is read
    const homomorphism = new Map(atomMapping);
    const imageOf = (name: string): number => {
      let image = homomorphism.get(name);
      if (image === undefined) {
        image = groups.getGroupOfExpression(boundExpressions.get(name)!, imageOf);
        homomorphism.set(name, image);
      }
      return image;
    };
    // A distinguished variable has an image already, which has to be that of the expression it is bound to
    if (query.conditions.every(condition => entailedGroups.has(groups.getGroupOfExpression(condition, imageOf))) &&
      query.binds.every(({ variable, expression }) =>
        imageOf(variable.value) === groups.getGroupOfExpression(expression, imageOf))) {
      return homomorphism;
    }
  }
}

/**
 * Extend a homomorphism so that it maps each of some elements onto any of some targets.
 * @param elements The elements to map.
 * @param targets The elements to map onto.
 * @param mapOne Gives every extension of a homomorphism that maps an element onto a target.
 * @param homomorphism The homomorphism to extend.
 * @return Every extension, lazily.
 */
function* mapEach<T>(
  elements: T[],
  targets: T[],
  mapOne: MapOne<T>,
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
 * @param groups The groups of the conjunctive query that is mapped into.
 * @param atom The atom to map.
 * @param target The atom to map it onto.
 * @param homomorphism The homomorphism to extend.
 * @return The extensions.
 */
function mapAtom(
  groups: BindingClusterSet,
  atom: Atom,
  target: Atom,
  homomorphism: Homomorphism,
): Iterable<Homomorphism> {
  if (getOperationSource(atom) !== getOperationSource(target)) {
    return [];
  }
  if (atom.type === Algebra.Types.PATTERN && target.type === Algebra.Types.PATTERN) {
    return definedOnly(mapPattern(groups, atom, target, homomorphism));
  }
  if (isMappingSource(atom) && isMappingSource(target) && readsSameRecords(atom, target)) {
    return mapReferences(groups, atom, target, homomorphism);
  }
  return [];
}

/**
 * Give every extension of a homomorphism that maps the variables of a SOURCE onto those of another one over the same
 * records: its record variable onto the other one, and each of its references onto the same reference.
 * @param groups The groups of the conjunctive query that is mapped into.
 * @param mappingSource The SOURCE to map.
 * @param target The SOURCE to map it onto.
 * @param homomorphism The homomorphism to extend.
 * @return The extensions.
 */
function mapReferences(
  groups: BindingClusterSet,
  mappingSource: MappingSource,
  target: MappingSource,
  homomorphism: Homomorphism,
): Iterable<Homomorphism> {
  // The position of a record is only known to an operation that binds it
  const withRecord = mappingSource.recordVariable ?
    target.recordVariable &&
      extend(mappingSource.recordVariable, groups.getGroupOfTerm(target.recordVariable), homomorphism) :
    homomorphism;
  if (!withRecord) {
    return [];
  }
  return mapEach(
    mappingSource.references,
    target.references,
    ({ variable, reference }, targetReference, partial) => reference === targetReference.reference ?
      definedOnly(extend(variable, groups.getGroupOfTerm(targetReference.variable), partial)) :
        [],
    withRecord,
  );
}

/**
 * Extend a homomorphism to map each term of a quad pattern onto that of another one.
 * @param groups The groups of the conjunctive query that is mapped into.
 * @param pattern The quad pattern to map.
 * @param target The one to map it onto.
 * @param homomorphism The homomorphism to extend.
 * @return The extension, or undefined if there is none.
 */
function mapPattern(
  groups: BindingClusterSet,
  pattern: Algebra.Pattern,
  target: Algebra.Pattern,
  homomorphism: Homomorphism,
): Homomorphism | undefined {
  return QUAD_TERM_NAMES.reduce<Homomorphism | undefined>((partial, position) => {
    const [ term, targetTerm ] = [ pattern[position], target[position] ];
    // The default graph is no value: a variable in the graph of a pattern only matches named graphs
    if (targetTerm.termType === 'DefaultGraph') {
      return term.equals(targetTerm) ? partial : undefined;
    }
    return partial && mapTerm(groups, term, groups.getGroupOfTerm(targetTerm), partial);
  }, homomorphism);
}

/**
 * Extend a homomorphism to map a term onto a group: a variable onto any group, a constant onto the group that is that
 * constant, and a triple term onto a group of the same shape.
 * @param groups The groups of the conjunctive query that is mapped into.
 * @param term The term to map.
 * @param group The group to map it onto.
 * @param homomorphism The homomorphism to extend.
 * @return The extension, or undefined if there is none.
 */
function mapTerm(
  groups: BindingClusterSet,
  term: RDF.Term,
  group: number,
  homomorphism: Homomorphism,
): Homomorphism | undefined {
  if (term.termType === 'Variable') {
    return extend(term, group, homomorphism);
  }
  if (term.termType !== 'Quad') {
    return groups.termOf(group)?.equals(term) ? homomorphism : undefined;
  }
  const children = groups.childrenOf(group);
  return children && triplePositions.reduce<Homomorphism | undefined>(
    (partial, position) => partial && mapTerm(groups, term[position], children[position], partial),
    homomorphism,
  );
}

/**
 * Extend a homomorphism to map a variable onto a group.
 * @param variable The variable.
 * @param group The group.
 * @param homomorphism The homomorphism to extend.
 * @return The extension, or undefined if the homomorphism maps the variable onto another group.
 */
function extend(variable: RDF.Variable, group: number, homomorphism: Homomorphism): Homomorphism | undefined {
  const image = homomorphism.get(variable.value);
  if (image === undefined) {
    return new Map(homomorphism).set(variable.value, group);
  }
  return image === group ? homomorphism : undefined;
}

/**
 * Give the homomorphism, if any, as the extensions of a mapping that has at most one.
 * @param homomorphism The homomorphism, if any.
 * @return The homomorphisms.
 */
function definedOnly(homomorphism: Homomorphism | undefined): Homomorphism[] {
  return homomorphism ? [ homomorphism ] : [];
}
