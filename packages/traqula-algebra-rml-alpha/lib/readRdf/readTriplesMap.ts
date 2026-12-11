import type * as RDF from '@rdfjs/types';
import { termToString } from 'rdf-string';
import { resolve } from 'relative-to-absolute-iri';
import { RmlAlgebra } from '../rmlAlgebra';
import {
  FORMATS_SPARQL_RESULTS,
  FORMATS_SPARQL_RESULTS_JSON,
  RDF_TYPE,
  RML_NAMESPACE,
  RmlVocabulary,
  SD_ENDPOINT,
} from '../RmlVocabulary';
import type { RmlReadIndir } from './core';
import type {
  RmlExpressionMap,
  RmlMap,
  RmlQuadMap,
  RmlSubjectMap,
  RmlTriplesMap,
  RmlObjectMap,
  RmlPlainTermMap,
} from './model';
import { describeMappingTerm, isRecordValueMap, isReferencingObjectMap, isSameLogicalSource } from './modelUtils';
import {
  LITERAL_PROPERTIES,
  readConstantTermMap,
  readExpressionMap,
  readObjectTermMap,
  readTermMaps,
} from './readTermMaps';

// Reading the triples maps of the mapping graph into the model.

const SUPPORTED_PROPERTIES: ReadonlySet<string> = new Set(Object.values(RmlVocabulary));

/**
 * The properties that only a triples map has, of which it needs no logical source if its maps have no references.
 */
const TRIPLES_MAP_PROPERTIES = [
  RmlVocabulary.logicalSource,
  RmlVocabulary.subjectMap,
  RmlVocabulary.subject,
  RmlVocabulary.predicateObjectMap,
];

/**
 * The properties of a term map, which a referencing object map does not have.
 */
const TERM_MAP_PROPERTIES = [
  RmlVocabulary.constant,
  RmlVocabulary.reference,
  RmlVocabulary.template,
  RmlVocabulary.termType,
  ...LITERAL_PROPERTIES,
];

/**
 * Read all triples maps of the RML mapping of the context, so that the whole mapping is checked before any of it is
 * translated. Each graph of the mapping is read as a mapping of its own, as the active graph of the mapping.
 * @return The triples maps, to translate with translateMapping.
 * @throws Error if the mapping is invalid, or uses a feature that is not supported, naming the graph if the mapping has
 * named graphs.
 */
export const readMapping: RmlReadIndir<'readMapping', RmlTriplesMap[], []> = {
  name: 'readMapping',
  fun: ({ SUBRULE }) => ({ mapping }) => {
    // Each graph is read as a mapping of its own, so that the triples of different graphs cannot clash
    const { activeGraph } = mapping;
    const graphs = mapping.getGraphs();
    const triplesMaps = graphs.flatMap((graph) => {
      mapping.activeGraph = graph;
      try {
        return SUBRULE(readActiveGraph);
      } catch (error: unknown) {
        // The same triples map can be in several graphs, so an error names the graph it is in, if there are several
        const isOnlyDefaultGraph = graph.termType === 'DefaultGraph' && graphs.length === 1;
        if (isOnlyDefaultGraph) {
          throw error;
        }
        const graphName = graph.termType === 'DefaultGraph' ? 'the default graph' : `the graph ${describeMappingTerm(graph)}`;
        throw new Error(`${(<Error> error).message}, in ${graphName}`, { cause: error });
      } finally {
        mapping.activeGraph = activeGraph;
      }
    });
    if (triplesMaps.length === 0) {
      throw createNoTriplesMapError();
    }
    return triplesMaps;
  },
};

/**
 * Read the triples maps of the active graph of the mapping.
 * @return The triples maps, which are the resources with a logical source, a subject map or a predicate-object map.
 * @throws Error if the graph uses RML features that are not supported, or RML properties without a triples map.
 */
export const readActiveGraph: RmlReadIndir<'readActiveGraph', RmlTriplesMap[], []> = {
  name: 'readActiveGraph',
  fun: ({ SUBRULE }) => ({ mapping }) => {
    // Refuse mappings that use RML features we would otherwise ignore silently
    const rmlProperties = mapping.getProperties().filter(property => property.startsWith(RML_NAMESPACE));
    const unsupportedProperty = rmlProperties.find(property => !SUPPORTED_PROPERTIES.has(property));
    if (unsupportedProperty) {
      throw new Error(`The RML property <${unsupportedProperty}> is not supported`);
    }

    // RML triples need a triples map in their own graph, so they would be dropped silently
    const triplesMaps = new Map(TRIPLES_MAP_PROPERTIES
      .flatMap(property => mapping.getSubjects(property))
      .map(triplesMap => [ termToString(triplesMap), triplesMap ]));
    if (triplesMaps.size === 0 && rmlProperties.length > 0) {
      throw createNoTriplesMapError();
    }
    return [ ...triplesMaps.values() ].map(triplesMap => SUBRULE(readTriplesMap, triplesMap));
  },
};

/**
 * Create the error for a mapping, or a graph of it, without triples maps.
 * @return The error.
 */
function createNoTriplesMapError(): Error {
  return new Error('The RML mapping has no triples map');
}

/**
 * Read a triples map, with a quad map per class of its subject map and per predicate and object map combination.
 * @param triplesMap The node of the triples map in the mapping.
 * @return The logical source, subject map and quad maps of the triples map.
 * @example triplesMap
 * ```turtle
 * <#PersonMapping> a rml:TriplesMap ;          # ← this term, a NamedNode
 *     rml:logicalSource [ rml:source "people.csv" ] .
 * ```
 */
export const readTriplesMap: RmlReadIndir<'readTriplesMap', RmlTriplesMap, [RDF.Term]> = {
  name: 'readTriplesMap',
  fun: ({ SUBRULE }) => ({ mapping, dataFactory }, triplesMap) => {
    const logicalSource = SUBRULE(readLogicalSource, triplesMap);
    const subjectMap = SUBRULE(readSubjectMap, triplesMap);

    // Without graph maps, the quads are generated in the default graph, which is the graph rml:defaultGraph
    const orDefaultGraph = (graphMaps: RmlPlainTermMap[]): RmlPlainTermMap[] =>
      (graphMaps.length > 0 ? graphMaps : [{ constant: dataFactory.namedNode(RmlVocabulary.defaultGraph) }]);

    // Each class of the subject map generates an rdf:type quad
    const classQuadMaps = subjectMap.classes.map<RmlQuadMap>(subjectClass => ({
      predicateMap: { constant: dataFactory.namedNode(RDF_TYPE) },
      objectMap: { constant: subjectClass },
      graphMaps: orDefaultGraph(subjectMap.graphMaps),
    }));

    // Each predicate-object map generates a quad per combination of its predicate and object maps,
    // in the graphs of both the subject map and the predicate-object map
    const predicateObjectQuadMaps = mapping.getObjects(triplesMap, RmlVocabulary.predicateObjectMap)
      .flatMap((predicateObjectMap) => {
        const graphMaps = orDefaultGraph([
          ...subjectMap.graphMaps,
          ...SUBRULE(
            readTermMaps,
            predicateObjectMap,
            RmlVocabulary.graphMap,
            RmlVocabulary.graph,
            'graph',
            triplesMap,
          ),
        ]);
        const objectMaps = SUBRULE(readObjectMaps, predicateObjectMap, triplesMap, logicalSource);
        const predicateMaps = SUBRULE(
          readTermMaps,
          predicateObjectMap,
          RmlVocabulary.predicateMap,
          RmlVocabulary.predicate,
          'predicate',
          triplesMap,
        );

        // Without either, the predicate-object map would generate nothing, without an error
        if (predicateMaps.length === 0 || objectMaps.length === 0) {
          throw new Error(`Expected a predicate and an object on the RML predicate-object map ${predicateObjectMap.value}`);
        }

        return predicateMaps.flatMap(predicateMap => objectMaps.map<RmlQuadMap>(objectMap =>
          ({ predicateMap, objectMap, graphMaps })));
      });

    const quadMaps = [ ...classQuadMaps, ...predicateObjectQuadMaps ];
    if (!logicalSource) {
      expectNoRecordValues(triplesMap, [
        subjectMap.termMap,
        ...quadMaps.flatMap(({ predicateMap, objectMap, graphMaps }) => [
          predicateMap,
          ...isReferencingObjectMap(objectMap) ? objectMap.joinConditions.map(({ child }) => child) : [ objectMap ],
          ...graphMaps,
        ]),
      ]);
    }
    return { logicalSource, subjectMap: subjectMap.termMap, quadMaps };
  },
};

/**
 * Check that the maps evaluated on the single iteration of a triples map without logical source need no values.
 * @param triplesMap The triples map without logical source.
 * @param maps The maps evaluated on its iteration.
 * @throws Error if a map, or its datatype or language map, has a reference or a template.
 */
function expectNoRecordValues(triplesMap: RDF.Term, maps: RmlMap[]): void {
  const needsValues = (map: RmlMap): boolean =>
    isRecordValueMap(map) || Boolean('literalMap' in map && map.literalMap && needsValues(map.literalMap.termMap));
  if (maps.some(needsValues)) {
    throw new Error(`Expected a <${RmlVocabulary.logicalSource}> on the RML triples map ${
      triplesMap.value}, as it has a map with a reference or template`);
  }
}

/**
 * Read the logical source of a triples map.
 * With a SPARQL results format as reference formulation, the iterator is a SELECT query over the source.
 * @param triplesMap The triples map.
 * @return The logical source, if the triples map has one, with CSV as default reference formulation of a document and
 * SPARQL JSON results as that of a SPARQL endpoint.
 * @throws Error if the source is invalid, if a SPARQL endpoint has no SPARQL results format as reference formulation,
 * or if a SPARQL results format has no query as iterator.
 * @example triplesMap
 * ```turtle
 * <#PersonMapping> rml:logicalSource [                  # ← this term
 *     rml:source [ rml:root rml:MappingDirectory ; rml:path "people.csv" ] ;
 *     # whereas rml:source "people.csv" is in the current working directory
 *     rml:referenceFormulation rml:CSV
 * ] .
 * ```
 */
export const readLogicalSource:
RmlReadIndir<'readLogicalSource', RmlAlgebra.LogicalSource | undefined, [RDF.Term]> = {
  name: 'readLogicalSource',
  fun: ({ SUBRULE }) => ({ mapping }, triplesMap) => {
    const logicalSource = mapping.getOptionalObject(triplesMap, RmlVocabulary.logicalSource);
    if (!logicalSource) {
      return;
    }

    const { sourceType, sourceUrl } =
      SUBRULE(readSource, mapping.getRequiredObject(logicalSource, RmlVocabulary.source));
    const isSparqlEndpoint = sourceType === RmlAlgebra.SourceTypes.SPARQL_ENDPOINT;
    const referenceFormulation = mapping.getOptionalObject(logicalSource, RmlVocabulary.referenceFormulation)?.value ??
      (isSparqlEndpoint ? FORMATS_SPARQL_RESULTS_JSON : RmlVocabulary.CSV);
    const isSparqlResults = referenceFormulation.startsWith(FORMATS_SPARQL_RESULTS);
    if (isSparqlEndpoint && !isSparqlResults) {
      throw new Error(`The reference formulation <${referenceFormulation}> of the SPARQL endpoint <${
        sourceUrl}> is not a SPARQL results format`);
    }
    const iterator = mapping.getOptionalObject(logicalSource, RmlVocabulary.iterator)?.value;
    if (isSparqlResults && iterator === undefined) {
      throw new Error(`Expected a <${RmlVocabulary.iterator}> with the SPARQL query of the reference formulation <${
        referenceFormulation}> on ${logicalSource.value} in the RML mapping`);
    }
    return { sourceType, sourceUrl, referenceFormulation, iterator };
  },
};

/**
 * Read the source of a logical source: a SPARQL endpoint, or the path of a document.
 * @param source The source.
 * @return The type and URL of the source.
 * @throws Error if the endpoint is not an absolute IRI, or if the root of the path is not the current working
 * directory, the mapping directory or a path.
 * @example source
 * ```turtle
 * [] rml:source [ a sd:Service ; sd:endpoint <http://example.org/sparql> ] .   # ← this term
 * ```
 */
export const readSource:
RmlReadIndir<'readSource', Pick<RmlAlgebra.LogicalSource, 'sourceType' | 'sourceUrl'>, [RDF.Term]> = {
  name: 'readSource',
  fun: () => ({ mapping, mappingDirectory }, source) => {
    const endpoint = mapping.getOptionalObject(source, SD_ENDPOINT);
    if (endpoint) {
      if (endpoint.termType !== 'NamedNode') {
        throw new Error(`The SPARQL endpoint ${describeMappingTerm(endpoint)} is not an IRI`);
      }
      if (!URL.canParse(endpoint.value)) {
        throw new Error(`The SPARQL endpoint ${describeMappingTerm(endpoint)} is not an absolute IRI`);
      }
      return { sourceType: RmlAlgebra.SourceTypes.SPARQL_ENDPOINT, sourceUrl: endpoint.value };
    }

    // The source is either a path itself, or a resource with a path and the root to resolve it against
    const sourcePath = source.termType === 'Literal' ?
      source.value :
      mapping.getRequiredObject(source, RmlVocabulary.path).value;
    const root = mapping.getOptionalObject(source, RmlVocabulary.root);
    return {
      sourceType: RmlAlgebra.SourceTypes.DOCUMENT,
      sourceUrl: resolveSourcePath(sourcePath, root, mappingDirectory),
    };
  },
};

/**
 * Resolve the path of a source against its root, which is the current working directory by default, following RML-IO.
 * @param sourcePath The relative path of the source.
 * @param root The root of the source: the current working directory, the mapping directory, or an absolute path.
 * @param mappingDirectory The IRI of the mapping directory; without it, paths in it are kept as is.
 * @return The path or IRI of the source, kept as is if it is relative to the current working directory.
 * @throws Error if the root is not the current working directory, the mapping directory or a path.
 */
function resolveSourcePath(sourcePath: string, root: RDF.Term | undefined, mappingDirectory: string | undefined):
string {
  // Without a trailing slash, a path would be resolved against the parent of the directory
  const asDirectory = (directory: string): string => directory.endsWith('/') ? directory : `${directory}/`;

  if (root?.termType === 'Literal') {
    return `${asDirectory(root.value)}${sourcePath}`;
  }
  if (root === undefined || root.value === RmlVocabulary.CurrentWorkingDirectory) {
    return sourcePath;
  }
  if (root.value === RmlVocabulary.MappingDirectory) {
    // A path is not an IRI reference, so the characters with a meaning in IRIs are encoded before it is resolved
    const pathReference = sourcePath.replaceAll(/[#%?]/gu, encodeURIComponent);
    return mappingDirectory === undefined ? sourcePath : resolve(pathReference, asDirectory(mappingDirectory));
  }
  throw new Error(
      `The RML source root ${describeMappingTerm(root)} is not <${RmlVocabulary.CurrentWorkingDirectory}>, <${RmlVocabulary.MappingDirectory}> or a literal path`,
  );
}

/**
 * Read the subject map of a triples map, with its classes and graph maps.
 * @param triplesMap The node of the triples map in the mapping.
 * @return The term map of the subjects, with the classes and graph maps that apply to all quads of the triples map.
 * @throws Error if the triples map does not have exactly one subject map, or if a class is not an IRI.
 * @example triplesMap
 * ```turtle
 * <#PersonMapping> rml:subjectMap [                    # ← this term
 *     rml:template "http://ex.org/person/{id}" ;
 *     rml:class ex:Person ;                            # adds a quad <person> rdf:type ex:Person
 *     rml:graph ex:People                              # puts all quads of the triples map in ex:People
 * ] .
 * ```
 */
export const readSubjectMap: RmlReadIndir<'readSubjectMap', RmlSubjectMap, [RDF.Term]> = {
  name: 'readSubjectMap',
  fun: ({ SUBRULE }) => ({ mapping }, triplesMap) => {
    const termMaps = SUBRULE(
      readTermMaps,
      triplesMap,
      RmlVocabulary.subjectMap,
      RmlVocabulary.subject,
      'subject',
      triplesMap,
    );
    if (termMaps.length !== 1) {
      throw new Error(`Expected exactly one subject map on the RML triples map ${triplesMap.value}`);
    }

    // The classes and graph maps are only found on a subject map node, not on the constant shortcut
    const subjectMaps = mapping.getObjects(triplesMap, RmlVocabulary.subjectMap);
    const classes = subjectMaps.flatMap(subjectMap => mapping.getObjects(subjectMap, RmlVocabulary.class));
    // A class is the object of an rdf:type quad, so it must be an IRI
    const classIris = classes.map((subjectClass) => {
      if (subjectClass.termType !== 'NamedNode') {
        throw new Error(`The RML class ${describeMappingTerm(subjectClass)} is not an IRI`);
      }
      return subjectClass;
    });
    return {
      termMap: termMaps[0],
      classes: classIris,
      graphMaps: subjectMaps.flatMap(subjectMap =>
        SUBRULE(readTermMaps, subjectMap, RmlVocabulary.graphMap, RmlVocabulary.graph, 'graph', triplesMap)),
    };
  },
};

/**
 * Read the object maps of a predicate-object map, including those that refer to a parent triples map.
 * @param predicateObjectMap The predicate-object map.
 * @param triplesMap The triples map of the predicate-object map.
 * @param logicalSource The logical source of the triples map, if any.
 * @return The object maps, with the parent subject map for a referencing object map without join conditions.
 * @throws Error if a referencing object map has term map properties, lacks join conditions for another logical
 * source, or has a parent without logical source of which a map needs values, or if another object map has join
 * conditions.
 * @example predicateObjectMap
 * ```turtle
 * <#PersonMapping> rml:predicateObjectMap [            # ← this term
 *     rml:predicate ex:livesIn ;
 *     rml:object ex:Earth ;                            # a constant
 *     rml:objectMap [ rml:reference "city" ] ;         # a term map
 *     rml:objectMap [                                  # a referencing object map
 *         rml:parentTriplesMap <#CityMapping> ;
 *         rml:joinCondition [ rml:child "city_id" ; rml:parent "id" ]
 *     ]
 * ] .
 * ```
 */
export const readObjectMaps:
RmlReadIndir<'readObjectMaps', RmlObjectMap[], [RDF.Term, RDF.Term, RmlAlgebra.LogicalSource | undefined]> = {
  name: 'readObjectMaps',
  fun: ({ SUBRULE }) => ({ mapping }, predicateObjectMap, triplesMap, logicalSource) => {
    const constantObjectMaps = mapping.getObjects(predicateObjectMap, RmlVocabulary.object).map(constant =>
      SUBRULE(readConstantTermMap, constant, 'object'));

    const objectMaps = mapping.getObjects(predicateObjectMap, RmlVocabulary.objectMap).map((objectMap) => {
      const parentTriplesMap = mapping.getOptionalObject(objectMap, RmlVocabulary.parentTriplesMap);
      if (!parentTriplesMap) {
        // Join conditions select the records of a parent triples map, so they would be dropped silently
        if (mapping.getObjects(objectMap, RmlVocabulary.joinCondition).length > 0) {
          throw new Error(
              `The RML property <${RmlVocabulary.joinCondition}> is not supported on the object map ${objectMap.value} without a <${RmlVocabulary.parentTriplesMap}>`,
          );
        }
        return SUBRULE(readObjectTermMap, objectMap, triplesMap);
      }

      // A referencing object map generates the subjects of its parent, so term map properties would be dropped silently
      const termMapProperty = mapping.findProperty(objectMap, TERM_MAP_PROPERTIES);
      if (termMapProperty) {
        throw new Error(`The RML property <${termMapProperty}> is not supported on the referencing object map ${objectMap.value}`);
      }

      // A referencing object map takes the subjects of the parent triples map, for the records that join
      const parentSubjectMap = SUBRULE(readSubjectMap, parentTriplesMap).termMap;
      const joinConditions = mapping.getObjects(objectMap, RmlVocabulary.joinCondition)
        .map(joinCondition => ({
          child: SUBRULE(readJoinExpressionMap, joinCondition, RmlVocabulary.childMap, RmlVocabulary.child),
          parent: SUBRULE(readJoinExpressionMap, joinCondition, RmlVocabulary.parentMap, RmlVocabulary.parent),
        }));
      const parentLogicalSource = SUBRULE(readLogicalSource, parentTriplesMap);
      if (!parentLogicalSource) {
        expectNoRecordValues(parentTriplesMap, [ parentSubjectMap, ...joinConditions.map(({ parent }) => parent) ]);
      }
      if (joinConditions.length > 0) {
        return { parentLogicalSource, parentSubjectMap, joinConditions };
      }

      // Without join conditions, the parent subject map generates the objects from the same records (normalization
      // step 4), which RML-Core only allows if both triples maps have the same logical source
      if (!isSameLogicalSource(parentLogicalSource, logicalSource)) {
        throw new Error(
            `Expected a <${RmlVocabulary.joinCondition}> on the RML referencing object map ${objectMap.value}, as the logical source of its parent triples map is not the same`,
        );
      }
      return parentSubjectMap;
    });

    return [ ...constantObjectMaps, ...objectMaps ];
  },
};

/**
 * Read the child or parent side of a join condition.
 * @param joinCondition The join condition.
 * @param expressionMapProperty The IRI of the property that refers to an expression map.
 * @param referenceProperty The IRI of the shortcut property that refers to a reference.
 * @return The expression map generating the values to join on.
 * @example joinCondition
 * ```turtle
 * _:objectMap rml:joinCondition [                      # ← this term
 *     rml:child "city_id" ;                            # short for rml:childMap [ rml:reference "city_id" ]
 *     rml:parentMap [ rml:template "{country}-{id}" ]
 * ] .
 * ```
 */
export const readJoinExpressionMap:
RmlReadIndir<'readJoinExpressionMap', RmlExpressionMap, [RDF.Term, string, string]> = {
  name: 'readJoinExpressionMap',
  fun: ({ SUBRULE }) => ({ mapping }, joinCondition, expressionMapProperty, referenceProperty) => {
    const expressionMap = mapping.getOptionalObject(joinCondition, expressionMapProperty);
    if (expressionMap) {
      return SUBRULE(readExpressionMap, expressionMap);
    }
    return { reference: mapping.getRequiredObject(joinCondition, referenceProperty).value };
  },
};
