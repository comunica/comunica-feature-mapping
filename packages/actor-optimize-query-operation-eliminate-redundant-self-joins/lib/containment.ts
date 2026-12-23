import type { Bind, BindingClusterSet, MappingSource } from '@comunica/utils-mapping';
import {
  isMappingSource,
  readsSameRecords,
  termIsStaticTerm,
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
export type Homomorphism = ReadonlyMap<string, number>;

/**
 * Gives every extension of a homomorphism that maps an element onto a target.
 */
type MapOne<T> = (element: T, target: T, homomorphism: Homomorphism) => Iterable<Homomorphism>;

/**
 * Gives every extension of a homomorphism that maps an element.
 */
type MapElement<T> = (element: T, homomorphism: Homomorphism) => Iterable<Homomorphism>;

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
  const distinguishedMapping = new Map([ ...distinguishedNames ].map(name => [ name, groups.groupOf(name)! ]));
  const targetConditions = target.conditions.map(condition => groups.getGroupOfExpression(condition));

  /**
   * Check if a homomorphism maps a condition onto one of the target, or onto true.
   * @param condition The condition.
   * @param homomorphism The homomorphism.
   * @return If it does, so that the target entails the condition.
   */
  const isEntailed = (condition: Algebra.Expression, homomorphism: Homomorphism): boolean => {
    const image = groups.getGroupOfExpression(condition, name => homomorphism.get(name)!);
    return groups.knownTermOf(image)?.equals(termTrue) === true ||
      targetConditions.some(targetCondition => groups.resolveGroup(targetCondition) === image);
  };

  // The search is only exponential in the atoms
  let remainingExtensions = MAX_EXTENSIONS;
  const mapAtomOntoTargetAtom = ontoAnyOf<Atom>(target.atoms, (atom, targetAtom, homomorphism) =>
    remainingExtensions-- > 0 ? mapAtom(groups, atom, targetAtom, homomorphism) : []);
  for (const atomMapping of mapEach(query.atoms, mapAtomOntoTargetAtom, distinguishedMapping)) {
    const homomorphism = mapBinds(groups, query.binds, atomMapping);
    if (homomorphism && query.conditions.every(condition => isEntailed(condition, homomorphism))) {
      return homomorphism;
    }
  }
}

/**
 * Extend a homomorphism to map the variable of each bind onto the group of the value of its expression.
 * @param groups The groups of the conjunctive query that is mapped into.
 * @param binds The binds, in evaluation order.
 * @param homomorphism The homomorphism to extend, which maps the variables of the atoms.
 * @return The extension, or undefined if it maps a variable onto another group.
 */
function mapBinds(groups: BindingClusterSet, binds: Bind[], homomorphism: Homomorphism): Homomorphism | undefined {
  return binds.reduce<Homomorphism | undefined>(
    (partial, { variable, expression }) => partial &&
      extend(groups, variable, groups.getGroupOfExpression(expression, name => partial.get(name)!), partial),
    homomorphism,
  );
}

/**
 * Extend a homomorphism so that it maps each of some elements.
 * @param elements The elements to map.
 * @param mapElement Gives every extension of a homomorphism that maps an element.
 * @param homomorphism The homomorphism to extend.
 * @return Every extension, lazily.
 */
function* mapEach<T>(elements: T[], mapElement: MapElement<T>, homomorphism: Homomorphism): Generator<Homomorphism> {
  if (elements.length === 0) {
    yield homomorphism;
    return;
  }
  const [ element, ...rest ] = elements;
  for (const extended of mapElement(element, homomorphism)) {
    yield* mapEach(rest, mapElement, extended);
  }
}

/**
 * Map an element onto any of some targets.
 * @param targets The elements to map onto.
 * @param mapOne Gives every extension of a homomorphism that maps an element onto a target.
 * @return Gives every extension of a homomorphism that maps an element onto one of the targets, lazily.
 */
function ontoAnyOf<T>(targets: T[], mapOne: MapOne<T>): MapElement<T> {
  return function* (element, homomorphism) {
    for (const target of targets) {
      yield* mapOne(element, target, homomorphism);
    }
  };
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
      extend(groups, mappingSource.recordVariable, groups.groupOf(target.recordVariable.value)!, homomorphism) :
    homomorphism;
  if (!withRecord) {
    return [];
  }
  return mapEach(
    mappingSource.references,
    ontoAnyOf(target.references, ({ variable, reference }, targetReference, partial) =>
      reference === targetReference.reference ?
        definedOnly(extend(groups, variable, groups.groupOf(targetReference.variable.value)!, partial)) :
          []),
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
    return extend(groups, term, group, homomorphism);
  }
  if (termIsStaticTerm(term)) {
    return groups.knownTermOf(group)?.equals(term) ? homomorphism : undefined;
  }
  const children = groups.childrenOf(group);
  return children && triplePositions.reduce<Homomorphism | undefined>(
    (partial, position) => partial && mapTerm(groups, (<RDF.BaseQuad> term)[position], children[position], partial),
    homomorphism,
  );
}

/**
 * Extend a homomorphism to map a variable onto a group.
 * @param groups The groups of the conjunctive query that is mapped into.
 * @param variable The variable.
 * @param group The group.
 * @param homomorphism The homomorphism to extend.
 * @return The extension, or undefined if the homomorphism maps the variable onto another group.
 */
function extend(
  groups: BindingClusterSet,
  variable: RDF.Variable,
  group: number,
  homomorphism: Homomorphism,
): Homomorphism | undefined {
  const image = homomorphism.get(variable.value);
  if (image === undefined) {
    return new Map(homomorphism).set(variable.value, group);
  }
  return groups.resolveGroup(image) === groups.resolveGroup(group) ? homomorphism : undefined;
}

/**
 * Give the homomorphism, if any, as the extensions of a mapping that has at most one.
 * @param homomorphism The homomorphism, if any.
 * @return The homomorphisms.
 */
function definedOnly(homomorphism: Homomorphism | undefined): Homomorphism[] {
  return homomorphism ? [ homomorphism ] : [];
}
