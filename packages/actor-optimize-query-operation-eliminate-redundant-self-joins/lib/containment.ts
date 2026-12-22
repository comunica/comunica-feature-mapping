import type { MappingSource } from '@comunica/utils-mapping';
import {
  booleanConstantOf,
  collectVariableNames,
  expressionsEqual,
  isMappingSource,
  isRdfVar,
  isVariableExpression,
  operationTransformer,
  readsSameRecords,
} from '@comunica/utils-mapping';
import { getOperationSource } from '@comunica/utils-query-operation';
import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';
import { QUAD_TERM_NAMES } from 'rdf-terms';
import type { Atom, Bind, ConjunctiveQuery } from './ConjunctiveQuery';

/**
 * The term of one conjunctive query that each variable of another one maps to: its image.
 */
export type Homomorphism = ReadonlyMap<string, RDF.Term>;

/**
 * Gives every extension of a homomorphism that maps an element onto a target.
 */
type MapOne<T> = (element: T, target: T, homomorphism: Homomorphism) => Iterable<Homomorphism>;

/**
 * Gives every extension of a homomorphism that maps an element.
 */
type MapElement<T> = (element: T, homomorphism: Homomorphism) => Iterable<Homomorphism>;

/**
 * The most extensions that one search for a homomorphism tries, as the search is exponential in the atoms: past it, the
 * search finds none.
 */
const MAX_EXTENSIONS = 1_000;

/**
 * Find a homomorphism that maps the atoms, conditions and the binds they read of a conjunctive query into another one,
 * and keeps some variables. Each solution of the other one then gives a solution of the conjunctive query.
 * @param query The conjunctive query to map.
 * @param target The conjunctive query to map it into.
 * @param distinguishedVariables The variables that the homomorphism maps onto themselves, whose binds it maps too.
 * @param isAccepted Checks a homomorphism that the search found, which otherwise searches on.
 * @return The homomorphism, or undefined if the search finds none.
 */
export function findHomomorphism(
  query: ConjunctiveQuery,
  target: ConjunctiveQuery,
  distinguishedVariables: RDF.Variable[],
  isAccepted: (homomorphism: Homomorphism) => boolean,
): Homomorphism | undefined {
  // Manage budget
  let remainingExtensions = MAX_EXTENSIONS;
  const withinBudget = <T>(mapOne: MapOne<T>): MapOne<T> =>
    (element, targetElement, homomorphism) =>
      remainingExtensions-- > 0 ? mapOne(element, targetElement, homomorphism) : [];

  // A copy reads the representative of its group in both conjunctive queries, so the search maps the other binds, and
  // a distinguished variable maps through the term it is fixed to
  const distinguishedMapping = mapDistinguishedVariables(query, target, distinguishedVariables);
  if (!distinguishedMapping) {
    return;
  }

  /**
   * Check if a homomorphism maps a condition onto one of the target, or onto true.
   * @param condition The condition.
   * @param homomorphism The homomorphism.
   * @return If the target entails the mapped condition.
   */
  const isEntailed = (condition: Algebra.Expression, homomorphism: Homomorphism): boolean => {
    const mapped = substitute(condition, homomorphism);
    return booleanConstantOf(mapped) === true ||
      target.conditions.some(targetCondition => expressionsEqual(mapped, targetCondition));
  };
  const targetBinds = target.binds.filter(bind => !isCopy(bind));

  /**
   * Extend a homomorphism to map a bind onto each bind of the target with the same expression, once its variables are
   * mapped.
   * @param bind The bind, which is no copy.
   * @param homomorphism The homomorphism to extend.
   * @return Every extension, lazily.
   */
  function* mapBindOntoTargetBind(bind: Bind, homomorphism: Homomorphism): Generator<Homomorphism> {
    const mapped = substitute(bind.expression, homomorphism);
    for (const targetBind of targetBinds) {
      if (remainingExtensions-- > 0 && expressionsEqual(mapped, targetBind.expression)) {
        yield* definedOnly(extend(homomorphism, bind.variable, targetBind.variable));
      }
    }
  }

  const binds = bindsReadFor(query, distinguishedVariables).filter(bind => !isCopy(bind));
  const mapAtomOntoTargetAtom = ontoAnyOf(target.atoms, withinBudget(mapAtom));
  for (const atomMapping of mapEach(query.atoms, mapAtomOntoTargetAtom, distinguishedMapping)) {
    for (const mapping of mapEach(binds, mapBindOntoTargetBind, atomMapping)) {
      if (query.conditions.every(condition => isEntailed(condition, mapping))) {
        const homomorphism = withCopiesAndDistinguishedVariables(query, mapping, distinguishedVariables);
        if (isAccepted(homomorphism)) {
          return homomorphism;
        }
      }
    }
  }
}

/**
 * Check if a bind is a copy: a bind of a variable.
 * @param bind The bind.
 * @return If its expression is a variable.
 */
function isCopy(bind: Bind): boolean {
  return isVariableExpression(bind.expression);
}

/**
 * Map the term that a bind fixes each distinguished variable to in a conjunctive query, or else the variable itself,
 * onto that in another one. A variable fixed to a constant, which pins its group, has to be fixed to the same constant
 * in the other one.
 * @param query The conjunctive query.
 * @param target The other conjunctive query.
 * @param distinguishedVariables The variables that the homomorphism maps onto themselves, whose binds it maps too.
 * @return The homomorphism, or undefined if a distinguished variable is fixed to constants that differ.
 */
function mapDistinguishedVariables(
  query: ConjunctiveQuery,
  target: ConjunctiveQuery,
  distinguishedVariables: RDF.Variable[],
): Homomorphism | undefined {
  const [ queryFixedTerms, targetFixedTerms ] = [ query, target ].map(getFixedTerms);
  let homomorphism: Homomorphism | undefined = new Map();
  for (const variable of distinguishedVariables) {
    const term = queryFixedTerms.get(variable.value) ?? variable;
    const targetTerm = targetFixedTerms.get(variable.value) ?? variable;
    if (term.termType === 'Variable') {
      homomorphism = homomorphism && extend(homomorphism, term, targetTerm);
    } else if (!term.equals(targetTerm)) {
      return undefined;
    }
  }
  return homomorphism;
}

/**
 * Get the term that each bind of a term fixes its variable to: the representative that a copy reads, or a constant.
 * @param query The conjunctive query.
 * @return The term of each such bind, by the name of its variable.
 */
function getFixedTerms(query: ConjunctiveQuery): Map<string, RDF.Term> {
  return new Map(query.binds.flatMap(({ variable, expression }) => expression.subType === Algebra.ExpressionTypes.TERM ?
      [[ variable.value, expression.term ]] :
      []));
}

/**
 * Complete a homomorphism that the search found: the variable of each copy maps onto the image of its representative,
 * and each distinguished variable onto itself.
 * @param query The conjunctive query that it maps.
 * @param mapping The homomorphism of its atoms and the binds that are no copies.
 * @param distinguishedVariables The variables that the homomorphism maps onto themselves.
 * @return The homomorphism.
 */
function withCopiesAndDistinguishedVariables(
  query: ConjunctiveQuery,
  mapping: Homomorphism,
  distinguishedVariables: RDF.Variable[],
): Homomorphism {
  const homomorphism = new Map(mapping);
  for (const { variable, expression } of query.binds) {
    const image = isVariableExpression(expression) ? mapping.get(expression.term.value) : undefined;
    if (image) {
      homomorphism.set(variable.value, image);
    }
  }
  for (const variable of distinguishedVariables) {
    homomorphism.set(variable.value, variable);
  }
  return homomorphism;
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
    target.recordVariable && extend(homomorphism, mappingSource.recordVariable, target.recordVariable) :
    homomorphism;
  // The records that groups drop can give the target a solution
  if (!withRecord || mappingSource.referenceGroups) {
    return [];
  }
  return mapEach(
    mappingSource.references,
    ontoAnyOf(target.references, ({ variable, reference }, targetReference, partial) =>
      reference === targetReference.reference ?
        definedOnly(extend(partial, variable, targetReference.variable)) :
          []),
    withRecord,
  );
}

/**
 * Get the binds of a conjunctive query whose variables are distinguished, or read by its conditions or by such binds.
 * Another bind gives a variable that nothing reads, so leaving it out keeps the solutions on the distinguished ones.
 * @param query The conjunctive query.
 * @param distinguishedVariables The variables its solutions are restricted to.
 * @return The binds, in evaluation order.
 */
export function bindsReadFor(query: ConjunctiveQuery, distinguishedVariables: RDF.Variable[]): Bind[] {
  const readNames = new Set([
    ...distinguishedVariables.map(variable => variable.value),
    ...query.conditions.flatMap(condition => [ ...collectVariableNames(operationTransformer, condition) ]),
  ]);

  const readBinds: Bind[] = [];
  // A bind is only read by the binds after it
  for (const bind of query.binds.toReversed()) {
    if (readNames.has(bind.variable.value)) {
      readBinds.unshift(bind);
      // Collect vars in expression, not very expensive since it does not traverse the input over and over again.
      for (const name of collectVariableNames(operationTransformer, bind.expression)) {
        readNames.add(name);
      }
    }
  }
  return readBinds;
}

/**
 * Write the terms that a homomorphism maps variables to into an expression.
 * @param expression The expression of a bind or condition, which reads the variables of atoms and of binds that are no
 *   copies only, all of which the homomorphism maps.
 * @param homomorphism The homomorphism.
 * @return The mapped expression.
 */
function substitute(expression: Algebra.Expression, homomorphism: Homomorphism): Algebra.Expression {
  return <Algebra.Expression> operationTransformer.transformObject(
    expression,
    object => isRdfVar(object) ? homomorphism.get(object.value)! : object,
  );
}

/**
 * Extend a homomorphism to map each term of a quad pattern or triple term onto that of another one.
 * @param quad The quad pattern or triple term to map.
 * @param target The one to map it onto.
 * @param homomorphism The homomorphism to extend.
 * @return The extension, or undefined if there is none.
 */
function unifyQuads(quad: RDF.BaseQuad, target: RDF.BaseQuad, homomorphism: Homomorphism): Homomorphism | undefined {
  return QUAD_TERM_NAMES.reduce<Homomorphism | undefined>(
    (partial, position) => partial && unifyTerms(quad[position], target[position], partial),
    homomorphism,
  );
}

/**
 * Extend a homomorphism to map a term onto another one: a variable onto any term, and any other term onto itself.
 * @param term The term to map.
 * @param target The term to map it onto.
 * @param homomorphism The homomorphism to extend.
 * @return The extension, or undefined if there is none.
 */
function unifyTerms(term: RDF.Term, target: RDF.Term, homomorphism: Homomorphism): Homomorphism | undefined {
  if (term.termType === 'Variable') {
    return extend(homomorphism, term, target);
  }
  if (term.termType === 'Quad') {
    return target.termType === 'Quad' ? unifyQuads(term, target, homomorphism) : undefined;
  }
  return term.equals(target) ? homomorphism : undefined;
}

/**
 * Extend a homomorphism to map a variable onto a term.
 * @param homomorphism The homomorphism to extend.
 * @param variable The variable.
 * @param term The term, which is no default graph: a variable in the graph of a pattern only matches named graphs.
 * @return The extension, or undefined if the homomorphism maps the variable to another term, or the term is a default
 *   graph.
 */
function extend(homomorphism: Homomorphism, variable: RDF.Variable, term: RDF.Term): Homomorphism | undefined {
  const image = homomorphism.get(variable.value);
  if (image) {
    return image.equals(term) ? homomorphism : undefined;
  }
  return term.termType === 'DefaultGraph' ? undefined : new Map(homomorphism).set(variable.value, term);
}

/**
 * Give the homomorphism, if any, as the extensions of a mapping that has at most one.
 * @param homomorphism The homomorphism, if any.
 * @return The homomorphisms.
 */
function definedOnly(homomorphism: Homomorphism | undefined): Homomorphism[] {
  return homomorphism ? [ homomorphism ] : [];
}
