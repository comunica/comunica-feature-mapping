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
 * The term of one conjunctive query that each variable of another one maps to.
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
 * @param keptVariables The variables that the homomorphism maps onto themselves, whose binds it maps too.
 * @param isAccepted Checks a homomorphism that the search found, which otherwise searches on.
 * @return The homomorphism, or undefined if the search finds none.
 */
export function findHomomorphism(
  query: ConjunctiveQuery,
  target: ConjunctiveQuery,
  keptVariables: RDF.Variable[],
  isAccepted: (homomorphism: Homomorphism) => boolean,
): Homomorphism | undefined {
  // Manage budget
  let remainingExtensions = MAX_EXTENSIONS;
  const withinBudget = <T>(mapOne: MapOne<T>): MapOne<T> =>
    (element, mappedElement, homomorphism) =>
      remainingExtensions-- > 0 ? mapOne(element, mappedElement, homomorphism) : [];

  const identity: Homomorphism = new Map(keptVariables.map(variable => [ variable.value, variable ]));

  // Binds and conditions are compared up to the copies of the target, so that a copy chain on either side maps
  const resolveCopies = createCopyResolver(target);
  const resolvedTargetConditions = target.conditions.map(resolveCopies);
  const resolvedTargetExpressions = new Map(target.binds.map(bind => [ bind, resolveCopies(bind.expression) ]));
  const mapBind: MapOne<Bind> = (bind, targetBind, homomorphism) => {
    const mapped = resolveCopies(substitute(bind.expression, homomorphism));
    return expressionsEqual(mapped, resolvedTargetExpressions.get(targetBind)!) ?
      definedOnly(extend(homomorphism, bind.variable, targetBind.variable)) :
        [];
  };
  const isEntailed = (condition: Algebra.Expression, homomorphism: Homomorphism): boolean => {
    const mapped = resolveCopies(substitute(condition, homomorphism));
    return booleanConstantOf(mapped) === true ||
      resolvedTargetConditions.some(targetCondition => expressionsEqual(mapped, targetCondition));
  };

  const mapAtomOntoTargetAtom = ontoAnyOf(target.atoms, withinBudget(mapAtom));
  const mapBindOntoTargetBind = ontoAnyOf(target.binds, withinBudget(mapBind));
  // A bind maps onto a bind of the target, and a copy also onto the term that it copies there
  function* mapBindIntoTarget(bind: Bind, homomorphism: Homomorphism): Generator<Homomorphism> {
    yield* definedOnly(mapCopy(bind, homomorphism));
    yield* mapBindOntoTargetBind(bind, homomorphism);
  }

  const binds = bindsReadFor(query, keptVariables);
  for (const atomMapping of mapEach(query.atoms, mapAtomOntoTargetAtom, identity)) {
    for (const mapping of mapEach(binds, mapBindIntoTarget, atomMapping)) {
      if (query.conditions.every(condition => isEntailed(condition, mapping)) &&
        isAccepted(mapping)) {
        return mapping;
      }
    }
  }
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
  if (!withRecord) {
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
 * Create the function that writes an expression over a conjunctive query without its copies: a variable that binds
 * copy from another one becomes the first of that chain, and an expression that is the variable of another bind
 * becomes the expression of that bind. Both give the same value in every solution.
 * `BIND(STR(?c) AS ?k) BIND(?k AS ?key)` gives `?key` and `?k` the expression `STR(?c)`.
 * @param query The conjunctive query.
 * @return Gives an expression over the conjunctive query without its copies.
 */
function createCopyResolver(query: ConjunctiveQuery): (expression: Algebra.Expression) => Algebra.Expression {
  // A bind only reads the variables of atoms and earlier binds, so the source of an earlier copy is final already
  const copySources = new Map<string, RDF.Term>();
  const bindExpressions = new Map<string, Algebra.Expression>();
  for (const { variable, expression } of query.binds) {
    if (isVariableExpression(expression)) {
      copySources.set(variable.value, copySources.get(expression.term.value) ?? expression.term);
    } else {
      bindExpressions.set(variable.value, substitute(expression, copySources));
    }
  }
  return (expression) => {
    const renamed = substitute(expression, copySources);
    return isVariableExpression(renamed) ? bindExpressions.get(renamed.term.value) ?? renamed : renamed;
  };
}

/**
 * Give the extension of a homomorphism that maps the variable of a bind that copies a variable onto the term that the
 * copied one maps to. The copy then holds in the target as it is, without a bind there: `BIND(?b AS ?a)` holds where
 * both map onto `?c`.
 * @param bind The bind to map.
 * @param homomorphism The homomorphism to extend.
 * @return The extension, or undefined if the bind is no copy of a mapped variable, or its variable maps elsewhere.
 */
function mapCopy(bind: Bind, homomorphism: Homomorphism): Homomorphism | undefined {
  const copiedTerm = isVariableExpression(bind.expression) ?
    homomorphism.get(bind.expression.term.value) :
    undefined;
  return copiedTerm && extend(homomorphism, bind.variable, copiedTerm);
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
 * Write the terms that a homomorphism maps variables to into an expression, and keep the other variables.
 * @param expression The expression of a bind or condition.
 * @param homomorphism The homomorphism.
 * @return The mapped expression.
 */
export function substitute(expression: Algebra.Expression, homomorphism: Homomorphism): Algebra.Expression {
  return <Algebra.Expression> operationTransformer.transformObject(
    expression,
    object => isRdfVar(object) ? homomorphism.get(object.value) ?? object : object,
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
