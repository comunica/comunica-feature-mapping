import { RmlAlgebra } from '../rmlAlgebra';
import type { RmlTranslateIndir } from './core';
import type { RmlNormalizedTriplesMap, RmlReferencingObjectMap, RmlTriplesMap } from './model';
import { isReferencingObjectMap } from './modelUtils';
import { translateJoinValue, translateTermMap } from './translateExpressions';
import type { RmlSourceAttributes } from './translateSources';
import { translateFreshAttribute, translateSource } from './translateSources';

// Translating the triples maps of a mapping into the RML algebra, following Algorithm 1 of
// https://arxiv.org/abs/2503.10385, after the normalization of its Appendix A.

/**
 * Translate the triples maps of an RML mapping into the RML algebra, following Algorithm 1.
 * @param triplesMaps The triples maps, as read by {@link readMapping}.
 * @return The union of a relation per normalized triples map, with the attributes subject, predicate, object and graph,
 * from which Definition 3 creates the RDF dataset that the mapping generates.
 */
export const translateMapping: RmlTranslateIndir<'translateMapping', RmlAlgebra.Union, [RmlTriplesMap[]]> = {
  name: 'translateMapping',
  fun: ({ SUBRULE }) => ({ algebraFactory }, triplesMaps) => algebraFactory.createUnion(triplesMaps
    .flatMap(triplesMap => SUBRULE(normalizeTriplesMap, triplesMap))
    .map(normalizedTriplesMap => SUBRULE(translateNormalizedTriplesMap, normalizedTriplesMap))),
};

/**
 * Bring a triples map in normal form, following the normalization of Appendix A.
 * Reading the mapping already took steps 1 to 3: classes are quad maps, shortcuts are term maps,
 * and each quad map has one predicate map and one object map.
 * This takes step 4, which replaces a referencing object map without join conditions by the subject map of its parent,
 * and steps 5 and 6, which give each quad map and graph map a triples map of its own.
 * @param triplesMap The triples map.
 * @return A normalized triples map per quad map and graph map.
 * @example triplesMap, which gives three normalized triples maps
 * ```turtle
 * <#PersonMapping> rml:subjectMap [ rml:template "person/{id}" ; rml:class ex:Person ] ;   # ← 1: rdf:type ex:Person
 *     rml:predicateObjectMap [ rml:predicate ex:name ; rml:objectMap [ rml:reference "name" ] ;
 *         rml:graph ex:g1, ex:g2 ] .                                                          # ← 2 and 3: per graph
 * ```
 */
export const normalizeTriplesMap:
RmlTranslateIndir<'normalizeTriplesMap', RmlNormalizedTriplesMap[], [RmlTriplesMap]> = {
  name: 'normalizeTriplesMap',
  fun: () => (_, { logicalSource, subjectMap, quadMaps }) => quadMaps
    .flatMap(({ predicateMap, objectMap, graphMaps }) => {
      // Step 4: without join conditions, the parent subject map is evaluated on the records of this triples map,
      // which the reading checked to have the same logical source. Unlike Query 4, it keeps the term type of the
      // parent subject map, which can generate blank nodes.
      const normalizedObjectMap = isReferencingObjectMap(objectMap) && objectMap.joinConditions.length === 0 ?
        objectMap.parentSubjectMap :
        objectMap;
      return graphMaps.map<RmlNormalizedTriplesMap>(graphMap =>
        ({ logicalSource, subjectMap, predicateMap, objectMap: normalizedObjectMap, graphMap }));
    }),
};

/**
 * Translate a normalized triples map into the RML algebra, following lines 4 to 27 of Algorithm 1.
 * @param normalizedTriplesMap The normalized triples map.
 * @return The projection on the attributes subject, predicate, object and graph of the extended source operator,
 * joined with the parent source operator for a referencing object map.
 * @example for a normalized triples map
 * ```turtle
 * <#PersonMapping> rml:logicalSource [ rml:source "people.csv" ] ;
 *     rml:subjectMap [ rml:template "person/{id}" ] ;
 *     rml:predicateObjectMap [ rml:predicate ex:name ; rml:objectMap [ rml:reference "name" ] ] .
 * ```
 * the operator is
 * ```text
 * Project^{subject, predicate, object, graph}(
 *   Extend^graph_rml:defaultGraph(Extend^object_a1(Extend^predicate_ex:name(
 *     Extend^subject_toIRI(concat("person/", iriSafe(a0)), base)(
 *       Source^(people.csv, ε, { a0 → id, a1 → name }))))))
 * ```
 */
export const translateNormalizedTriplesMap:
RmlTranslateIndir<'translateNormalizedTriplesMap', RmlAlgebra.Project, [RmlNormalizedTriplesMap]> = {
  name: 'translateNormalizedTriplesMap',
  fun: ({ SUBRULE }) => ({ algebraFactory }, { logicalSource, subjectMap, predicateMap, objectMap, graphMap }) => {
    const { subject, predicate, object, graph } = RmlAlgebra.QUAD_ATTRIBUTES;

    // Line 4: the source operator of the references of the term maps that are evaluated on the records of the
    // triples map, which, for a referencing object map, are those of its subject, predicate and graph maps,
    // and the child maps of its join conditions
    const isJoining = isReferencingObjectMap(objectMap);
    const { operation: source, attributes } = SUBRULE(
      translateSource,
      logicalSource,
      isJoining ? [ subjectMap, predicateMap, graphMap ] : [ subjectMap, predicateMap, objectMap, graphMap ],
      isJoining ? objectMap.joinConditions.map(({ child }) => child) : [],
    );

    // Lines 5 to 10
    let operation: RmlAlgebra.Operation = source;
    operation = algebraFactory.createExtend(operation, subject, SUBRULE(translateTermMap, subjectMap, attributes));
    operation = algebraFactory.createExtend(operation, predicate, SUBRULE(translateTermMap, predicateMap, attributes));

    // Lines 11 to 22
    operation = isJoining ?
      SUBRULE(translateReferencingObjectMap, operation, attributes, objectMap) :
      algebraFactory.createExtend(operation, object, SUBRULE(translateTermMap, objectMap, attributes));

    // Lines 23 to 26, where the reading gave a triples map without graph maps the graph map rml:defaultGraph
    operation = algebraFactory.createExtend(operation, graph, SUBRULE(translateTermMap, graphMap, attributes));

    // Line 27, where the union is taken by translateMapping
    return algebraFactory.createProject(operation, [ subject, predicate, object, graph ]);
  },
};

/**
 * Join a relation with the parent triples map of a referencing object map, and extend it with the objects,
 * following lines 12 to 20 of Algorithm 1.
 * Unlike lines 13 to 17, which join on the attributes of the child and parent references, each side is extended with
 * the string value of its child or parent map, so that a template or constant also joins, and so do values of
 * different datatypes, such as the number 1 of JSON and the string "1" of CSV.
 * @param operation The relation of the records of the triples map.
 * @param attributes The attribute of each reference of the source operator of the triples map.
 * @param objectMap The referencing object map, which has join conditions.
 * @return The relation extended with the subjects of the joined parent records as objects.
 * @example objectMap, with join condition rml:child "city_id" ; rml:parent "id"
 * ```text
 * Extend^object_toIRI(concat("city/", iriSafe(a5)), base)(
 *   EqJoin^{(a6, a7)}(
 *     Extend^a6_concat(a2)(operation),                    # a2 is "city_id" in the records of the triples map
 *     Extend^a7_concat(a5)(Source^(cities.csv, ε, { a5 → id }))))
 * ```
 */
export const translateReferencingObjectMap: RmlTranslateIndir<
  'translateReferencingObjectMap',
  RmlAlgebra.Operation,
  [RmlAlgebra.Operation, RmlSourceAttributes, RmlReferencingObjectMap]
> = {
  name: 'translateReferencingObjectMap',
  fun: ({ SUBRULE }) => ({ algebraFactory }, operation, attributes, objectMap) => {
    // Line 12: the parent source operator only reads the references of the parent subject map and the parent maps,
    // unlike Algorithm 2, which also reads those of all other term maps of the parent triples map,
    // and so drops the parent records without a value for any of them
    const { joinConditions, parentLogicalSource, parentSubjectMap } = objectMap;
    const parent = SUBRULE(
      translateSource,
      parentLogicalSource,
      [ parentSubjectMap ],
      joinConditions.map(({ parent: parentMap }) => parentMap),
    );

    // Lines 13 to 18
    let parentOperation: RmlAlgebra.Operation = parent.operation;
    const conditions = joinConditions.map<[ RmlAlgebra.Attribute, RmlAlgebra.Attribute ]>((joinCondition) => {
      const childAttribute = SUBRULE(translateFreshAttribute);
      operation = algebraFactory.createExtend(
        operation,
        childAttribute,
        SUBRULE(translateJoinValue, joinCondition.child, attributes),
      );
      const parentAttribute = SUBRULE(translateFreshAttribute);
      parentOperation = algebraFactory.createExtend(
        parentOperation,
        parentAttribute,
        SUBRULE(translateJoinValue, joinCondition.parent, parent.attributes),
      );
      return [ childAttribute, parentAttribute ];
    });
    operation = algebraFactory.createEqJoin(operation, parentOperation, conditions);

    // Lines 19 and 20
    return algebraFactory.createExtend(
      operation,
      RmlAlgebra.QUAD_ATTRIBUTES.object,
      SUBRULE(translateTermMap, parentSubjectMap, parent.attributes),
    );
  },
};
