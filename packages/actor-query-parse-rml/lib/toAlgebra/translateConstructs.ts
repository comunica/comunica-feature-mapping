import type { Algebra } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';
import { RML_NAMESPACE, RmlVocabulary } from '../RmlVocabulary';
import type { RmlAlgebraIndir } from './core';
import type { IRmlLogicalSource, IRmlQuadMap, IRmlReferencingObjectMap, RmlObjectMap, RmlTermMap } from './model';
import { readTriplesMap } from './readTriplesMap';
import { RmlLogicalSourceReferences } from './RmlLogicalSourceReferences';
import { translateTermMap } from './translateExpressions';
import { translateJoin, translateLogicalSource } from './translateSources';

// Translating a mapping into a union of constructs, from the mapping down to the terms of the quad patterns.

const SUPPORTED_PROPERTIES: ReadonlySet<string> = new Set(Object.values(RmlVocabulary));

/**
 * Translate the RML mapping of the context, following the translation of https://arxiv.org/abs/2503.10385.
 * @return A distinct union of construct operations, which gives the quads the mapping generates.
 * @throws Error if the mapping is invalid, or uses a feature that is not supported.
 */
export const translateMapping: RmlAlgebraIndir<'translateMapping', Algebra.Distinct, []> = {
  name: 'translateMapping',
  fun: ({ SUBRULE }) => ({ mapping, algebraFactory }) => {
    // Refuse mappings that use RML features we would otherwise ignore silently
    const unsupportedProperty = mapping.getProperties()
      .find(property => property.startsWith(RML_NAMESPACE) && !SUPPORTED_PROPERTIES.has(property));
    if (unsupportedProperty) {
      throw new Error(`The RML property <${unsupportedProperty}> is not supported`);
    }

    // Every resource with a logical source is a triples map
    const triplesMaps = mapping.getSubjects(RmlVocabulary.logicalSource);
    if (triplesMaps.length === 0) {
      throw new Error(`The RML mapping has no triples map with a <${RmlVocabulary.logicalSource}>`);
    }

    const constructs = triplesMaps.flatMap(triplesMap => SUBRULE(translateTriplesMap, triplesMap));

    // An RDF dataset is a set, while instantiating the quad patterns gives a bag
    return algebraFactory.createDistinct(constructs.length > 0 ?
      algebraFactory.createUnion(constructs) :
      algebraFactory.createConstruct(algebraFactory.createValues([], []), []));
  },
};

/**
 * Translate a triples map into one construct for all its quads without a join, and one per joining object map.
 * @param triplesMap The triples map to translate.
 * @return The construct operations that generate the quads of the triples map.
 * @throws Error if the triples map is invalid, or uses a feature that is not supported.
 * @example triplesMap, which gives two constructs
 * ```turtle
 * <#PersonMapping>                                     # ← this term
 *     rml:predicateObjectMap [ rml:predicate ex:name ; rml:objectMap [ rml:reference "name" ] ] ,  # construct 1
 *         [ rml:predicate ex:livesIn ; rml:objectMap [                                              # construct 2
 *             rml:parentTriplesMap <#CityMapping> ;
 *             rml:joinCondition [ rml:child "city_id" ; rml:parent "id" ]
 *         ] ] .
 * ```
 */
export const translateTriplesMap: RmlAlgebraIndir<'translateTriplesMap', Algebra.Construct[], [RDF.Term]> = {
  name: 'translateTriplesMap',
  fun: ({ SUBRULE }) => (_, triplesMap) => {
    const { logicalSource, subjectMap, quadMaps } = SUBRULE(readTriplesMap, triplesMap);

    // A parent triples map that reads the same records as this one needs no join
    const resolvedQuadMaps = quadMaps.map(quadMap =>
      ({ ...quadMap, objectMap: SUBRULE(resolveSameRecordObjectMap, logicalSource, quadMap.objectMap) }));

    // A join changes the bindings, so each joining quad map reads the logical source in a construct of its own,
    // while all other quad maps share a single construct
    const isJoining = ({ objectMap }: IRmlQuadMap): boolean => 'parentSubjectMap' in objectMap;
    const localQuadMaps = resolvedQuadMaps.filter(quadMap => !isJoining(quadMap));
    const joiningQuadMaps = resolvedQuadMaps.filter(isJoining);

    const constructs: Algebra.Construct[] = [];
    if (localQuadMaps.length > 0) {
      constructs.push(SUBRULE(translateConstruct, logicalSource, subjectMap, localQuadMaps));
    }
    for (const joiningQuadMap of joiningQuadMaps) {
      constructs.push(SUBRULE(translateConstruct, logicalSource, subjectMap, [ joiningQuadMap ]));
    }
    return constructs;
  },
};

/**
 * Get the object map that generates the objects without a join, if possible.
 * Without join conditions on the same logical source, the parent subject map reads the record of the child itself.
 * @param logicalSource The logical source of the triples map.
 * @param objectMap The object map.
 * @return The parent subject map if the object map needs no join, or else the object map itself.
 * @example objectMap, which becomes the subject map of <#AccountMapping>
 * ```turtle
 * <#PersonMapping> rml:logicalSource _:people ;
 *     rml:predicateObjectMap [ rml:predicate ex:account ; rml:objectMap [   # ← this object map
 *         rml:parentTriplesMap <#AccountMapping>                            # without join conditions
 *     ] ] .
 * <#AccountMapping> rml:logicalSource _:people ;                            # on the same logical source
 *     rml:subjectMap [ rml:template "http://ex.org/account/{id}" ] .
 * ```
 */
export const resolveSameRecordObjectMap: RmlAlgebraIndir<
  'resolveSameRecordObjectMap',
  RmlObjectMap,
  [IRmlLogicalSource, RmlObjectMap]
> = {
  name: 'resolveSameRecordObjectMap',
  fun: () => (_, logicalSource, objectMap) => {
    if (!('parentSubjectMap' in objectMap) || objectMap.joinConditions.length > 0) {
      return objectMap;
    }

    const { parentLogicalSource } = objectMap;
    const isSameLogicalSource = parentLogicalSource.sourceUrl === logicalSource.sourceUrl &&
      parentLogicalSource.referenceFormulation === logicalSource.referenceFormulation &&
      parentLogicalSource.iterator === logicalSource.iterator;
    return isSameLogicalSource ? objectMap.parentSubjectMap : objectMap;
  },
};

/**
 * The variables that the operation below a construct binds, which its patterns refer to.
 */
export interface IRmlConstructBindings {
  /**
   * The references to read from the logical source of the triples map.
   */
  references: RmlLogicalSourceReferences;
  /**
   * The references to read from the parent logical source of a joining object map.
   */
  parentReferences: RmlLogicalSourceReferences;
  /**
   * The variable per term map that is generated by an expression.
   */
  termVariables: Map<RmlTermMap, RDF.Variable>;
  /**
   * The expressions to bind to the term variables, in the order to extend the operation with.
   */
  termExpressions: [variable: RDF.Variable, expression: Algebra.Expression][];
}

/**
 * Create the construct that reads a logical source once, and generates the quads of all given quad maps.
 * @param logicalSource The logical source of the triples map.
 * @param subjectMap The map generating the subjects.
 * @param quadMaps The maps generating the predicates, objects and graphs; a joining one must be the only one.
 * @return A construct with a pattern per quad map, over an operation that binds a variable per generated term.
 * @throws Error if a template of a term map is invalid.
 * @example for a triples map with a single quad map
 * ```turtle
 * <#PersonMapping> rml:logicalSource [ rml:source "people.csv" ] ;
 *     rml:subjectMap [ rml:template "http://ex.org/person/{id}" ] ;
 *     rml:predicateObjectMap [ rml:predicate ex:name ; rml:objectMap [ rml:reference "name" ] ] .
 * ```
 * the construct is, in pseudo-SPARQL:
 * ```sparql
 * CONSTRUCT { ?term0 ex:name ?reference1 }
 * WHERE {
 *   # Each record of people.csv binds ?reference0 to its "id" and ?reference1 to its "name"
 *   BIND(<internal://rml/to-iri>("", "iri", "http://ex.org/person/", ?reference0) AS ?term0)
 * }
 * ```
 */
export const translateConstruct: RmlAlgebraIndir<
  'translateConstruct',
  Algebra.Construct,
  [IRmlLogicalSource, RmlTermMap, IRmlQuadMap[]]
> = {
  name: 'translateConstruct',
  fun: ({ SUBRULE }) => ({ algebraFactory, dataFactory }, logicalSource, subjectMap, quadMaps) => {
    // 1. Build the quad patterns. Translating their term maps collects, in the bindings,
    //    the references to read and the expressions to bind, which the operation below needs.
    const bindings: IRmlConstructBindings = {
      references: new RmlLogicalSourceReferences(dataFactory, 'reference'),
      parentReferences: new RmlLogicalSourceReferences(dataFactory, 'parentReference'),
      termVariables: new Map(),
      termExpressions: [],
    };
    let joiningObjectMap: IRmlReferencingObjectMap | undefined;

    const subject = SUBRULE(translatePatternTerm, bindings, subjectMap);
    const patterns = quadMaps.flatMap(({ predicateMap, objectMap, graphMaps }) => {
      const predicate = SUBRULE(translatePatternTerm, bindings, predicateMap);

      let object: RDF.Term;
      if ('parentSubjectMap' in objectMap) {
        // The object is a subject of the parent triples map, generated from the parent records
        joiningObjectMap = objectMap;
        object = SUBRULE(translateTermVariable, bindings, objectMap.parentSubjectMap, bindings.parentReferences);
      } else {
        object = SUBRULE(translatePatternTerm, bindings, objectMap);
      }

      return graphMaps.map((graphMap) => {
        const graph = SUBRULE(translatePatternTerm, bindings, graphMap);
        return algebraFactory.createPattern(subject, predicate, object, graph);
      });
    });

    // 2. Read the collected references from the logical source, joined with the parent one if needed
    let operation = joiningObjectMap ?
      SUBRULE(translateJoin, logicalSource, bindings.references, joiningObjectMap, bindings.parentReferences) :
      SUBRULE(translateLogicalSource, logicalSource, bindings.references);

    // 3. Bind the generated terms that the patterns refer to
    for (const [ variable, expression ] of bindings.termExpressions) {
      operation = algebraFactory.createExtend(operation, variable, expression);
    }

    return algebraFactory.createConstruct(operation, patterns);
  },
};

/**
 * Get the term of a quad pattern for a term map of the triples map itself.
 * @param bindings The variables of the construct.
 * @param termMap The term map.
 * @return A constant term, or the variable bound to the generated terms.
 * @throws Error if a template of the term map is invalid.
 * @example termMap, and the pattern term it gives
 * ```text
 * rml:predicate ex:name                                 → ex:name
 * rml:objectMap [ rml:reference "name" ]                → ?reference0, bound by the logical source
 * rml:subjectMap [ rml:template "http://ex.org/{id}" ] → ?term0, bound by an extend
 * ```
 */
export const translatePatternTerm:
RmlAlgebraIndir<'translatePatternTerm', RDF.Term, [IRmlConstructBindings, RmlTermMap]> = {
  name: 'translatePatternTerm',
  fun: ({ SUBRULE }) => (_, bindings, termMap) => {
    // A constant goes into the pattern as is,
    // except for a blank node, as blank nodes in a pattern differ per instantiation
    if ('constant' in termMap) {
      return termMap.constant.termType === 'BlankNode' ?
        SUBRULE(translateTermVariable, bindings, termMap, bindings.references) :
        termMap.constant;
    }

    // A referenced value that is used as is needs no expression, as the logical source already binds it
    const isReferencedLiteral = 'reference' in termMap && termMap.termType === RmlVocabulary.Literal &&
      !termMap.datatype && !termMap.language;
    if (isReferencedLiteral) {
      return bindings.references.getVariable(termMap.reference);
    }

    return SUBRULE(translateTermVariable, bindings, termMap, bindings.references);
  },
};

/**
 * Get the variable bound to the terms of a term map, adding its expression on first use.
 * @param bindings The variables of the construct.
 * @param termMap The term map.
 * @param references The references of the logical source that the term map reads.
 * @return The variable of the term map.
 * @throws Error if a template of the term map is invalid.
 */
export const translateTermVariable: RmlAlgebraIndir<
  'translateTermVariable',
  RDF.Variable,
  [IRmlConstructBindings, RmlTermMap, RmlLogicalSourceReferences]
> = {
  name: 'translateTermVariable',
  fun: ({ SUBRULE }) => ({ dataFactory }, bindings, termMap, references) => {
    let variable = bindings.termVariables.get(termMap);
    if (!variable) {
      variable = dataFactory.variable(`term${bindings.termVariables.size}`);
      bindings.termVariables.set(termMap, variable);
      bindings.termExpressions.push([ variable, SUBRULE(translateTermMap, termMap, references) ]);
    }
    return variable;
  },
};
