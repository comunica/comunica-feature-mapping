import type { RmlNormalizedTriplesMap, RmlReferencingObjectMap, RmlTriplesMap } from '../readRdf';
import { isReferencingObjectMap } from '../readRdf';
import { RmlAlgebra } from '../rmlAlgebra';
import { RmlVocabulary } from '../RmlVocabulary';
import type { RmlTranslateIndir } from './core';
import { translateJoinValue, translateTermMap } from './translateExpressions';
import type { RmlSourceAttributes } from './translateSources';
import { createFreshAttribute, translateSource } from './translateSources';

// Translating the triples maps of a mapping into the RML algebra, following Algorithm 1 of
// https://arxiv.org/abs/2503.10385.

/**
 * Translate the triples maps of a mapping into the RML algebra, following Algorithm 1.
 * @param triplesMaps The triples maps, as read by {@link readMapping}.
 * @return The union of a relation with the quad attributes per normalized triples map, or the empty relation with the
 * quad attributes that Algorithm 1 starts from (line 2) if there is none.
 */
export const translateMapping: RmlTranslateIndir<'translateMapping', RmlAlgebra.Operation, [RmlTriplesMap[]]> = {
  name: 'translateMapping',
  fun: ({ SUBRULE }) => ({ algebraFactory }, triplesMaps) => {
    const relations = triplesMaps
      .flatMap(triplesMap => SUBRULE(normalizeTriplesMap, triplesMap))
      .map(normalizedTriplesMap => SUBRULE(translateNormalizedTriplesMap, normalizedTriplesMap));
    return relations.length === 0 ?
      algebraFactory.createRelation([ ...RmlAlgebra.QUAD_ATTRIBUTE_LIST ], []) :
      algebraFactory.createUnion(relations);
  },
};

/**
 * Normalize a triples map into one per quad map and graph map (normalization steps 5 and 6).
 * Reading the mapping takes steps 1 to 4.
 * @param triplesMap The triples map.
 * @return The normalized triples maps.
 */
export const normalizeTriplesMap:
RmlTranslateIndir<'normalizeTriplesMap', RmlNormalizedTriplesMap[], [RmlTriplesMap]> = {
  name: 'normalizeTriplesMap',
  fun: () => (_, { logicalSource, subjectMap, quadMaps }) => quadMaps
    .flatMap(({ predicateMap, objectMap, graphMaps }) => graphMaps
      .map(graphMap => ({ logicalSource, subjectMap, predicateMap, objectMap, graphMap }))),
};

/**
 * Translate a normalized triples map into the RML algebra, following lines 4 to 27 of Algorithm 1.
 * @param normalizedTriplesMap The normalized triples map.
 * @return The projection of its relation on the quad attributes.
 */
export const translateNormalizedTriplesMap:
RmlTranslateIndir<'translateNormalizedTriplesMap', RmlAlgebra.Project, [RmlNormalizedTriplesMap]> = {
  name: 'translateNormalizedTriplesMap',
  fun: ({ SUBRULE }) => (
    { algebraFactory, dataFactory },
    { logicalSource, subjectMap, predicateMap, objectMap, graphMap },
  ) => {
    const { subject, predicate, object, graph } = RmlAlgebra.QUAD_ATTRIBUTES;

    // Line 4, reading only the references of the maps evaluated on the records of this triples map
    const isJoining = isReferencingObjectMap(objectMap);
    const { operation: source, attributes } = SUBRULE(
      translateSource,
      logicalSource,
      isJoining ? [ subjectMap, predicateMap, graphMap ] : [ subjectMap, predicateMap, objectMap, graphMap ],
      isJoining ? objectMap.joinConditions.map(({ child }) => child) : [],
    );

    // Lines 23 to 27, where every triples map has a graph map, rml:defaultGraph if the mapping gives none.
    // The graph comes first, as it scopes the blank nodes of the subject and object. A graph is in no graph itself,
    // so its blank node is that of the default graph, where a quad can thus describe it.
    const defaultGraph = algebraFactory.createTermExpression(dataFactory.namedNode(RmlVocabulary.defaultGraph));
    let operation: RmlAlgebra.Operation = source;
    operation = algebraFactory
      .createExtend(operation, graph, SUBRULE(translateTermMap, graphMap, attributes, defaultGraph));
    const quadGraph = algebraFactory.createAttributeExpression(graph);

    // Lines 5 to 22
    operation = algebraFactory
      .createExtend(operation, subject, SUBRULE(translateTermMap, subjectMap, attributes, quadGraph));
    operation = algebraFactory
      .createExtend(operation, predicate, SUBRULE(translateTermMap, predicateMap, attributes, quadGraph));
    operation = isJoining ?
      SUBRULE(translateReferencingObjectMap, operation, attributes, objectMap, quadGraph) :
      algebraFactory.createExtend(operation, object, SUBRULE(translateTermMap, objectMap, attributes, quadGraph));
    return algebraFactory.createProject(operation, [ ...RmlAlgebra.QUAD_ATTRIBUTE_LIST ]);
  },
};

/**
 * Join a relation with the parent of a referencing object map, and extend it with the objects (lines 12 to 20 of
 * Algorithm 1).
 * @param operation The relation of the records of the triples map.
 * @param attributes The attributes that the source operator of the triples map gives the references of each map.
 * @param objectMap The referencing object map.
 * @param quadGraph The expression of the graph of the quads, which scopes the blank nodes of the objects.
 * @return The extended join.
 */
export const translateReferencingObjectMap: RmlTranslateIndir<
  'translateReferencingObjectMap',
  RmlAlgebra.Operation,
  [RmlAlgebra.Operation, RmlSourceAttributes, RmlReferencingObjectMap, RmlAlgebra.Expression]
> = {
  name: 'translateReferencingObjectMap',
  fun: ({ SUBRULE }) => ({ algebraFactory }, operation, attributes, objectMap, quadGraph) => {
    const { joinConditions, parentLogicalSource, parentSubjectMap } = objectMap;
    const parent = SUBRULE(
      translateSource,
      parentLogicalSource,
      [ parentSubjectMap ],
      joinConditions.map(({ parent: parentMap }) => parentMap),
    );

    // Each side is extended with the string value of its child or parent map, on which they join
    let childOperation = operation;
    let parentOperation: RmlAlgebra.Operation = parent.operation;
    const conditions: [ RmlAlgebra.Attribute, RmlAlgebra.Attribute ][] = [];
    for (const { child: childMap, parent: parentMap } of joinConditions) {
      const childAttribute = SUBRULE(createFreshAttribute);
      const parentAttribute = SUBRULE(createFreshAttribute);
      childOperation = algebraFactory
        .createExtend(childOperation, childAttribute, SUBRULE(translateJoinValue, childMap, attributes));
      parentOperation = algebraFactory
        .createExtend(parentOperation, parentAttribute, SUBRULE(translateJoinValue, parentMap, parent.attributes));
      conditions.push([ childAttribute, parentAttribute ]);
    }

    return algebraFactory.createExtend(
      algebraFactory.createEqJoin(childOperation, parentOperation, conditions),
      RmlAlgebra.QUAD_ATTRIBUTES.object,
      SUBRULE(translateTermMap, parentSubjectMap, parent.attributes, quadGraph),
    );
  },
};
