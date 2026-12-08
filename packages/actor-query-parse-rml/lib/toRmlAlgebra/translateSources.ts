import type { MappingLogicalSource } from '@comunica/utils-mapping';
import type { RmlExpressionMap, RmlTermMap } from '../readRdf';
import { isConstantMap, isRecordBlankNodeMap, isReferenceMap, isTemplateText } from '../readRdf';
import type { RmlAlgebra } from '../rmlAlgebra';
import { XSD_INTEGER } from '../RmlVocabulary';
import type { RmlTranslateIndir } from './core';

// Translating logical sources into source operators, following Algorithm 2 of https://arxiv.org/abs/2503.10385.

/**
 * A map that is evaluated on the records of a logical source.
 */
export type RmlSourceMap = RmlTermMap | RmlExpressionMap;

/**
 * The attributes that a source operator gives.
 */
export interface RmlSourceAttributes {
  /**
   * The attribute of each reference of each map, the inverse of the function ℙ per map.
   * Maps share no attributes, so that each map takes its own values of a reference with several values in a record.
   */
  references: Map<RmlSourceMap, Map<string, RmlAlgebra.Attribute>>;
  /**
   * The attribute of the position of each record, if a blank node map without expression needs it.
   */
  record?: RmlAlgebra.Attribute;
}

/**
 * The relation of the records of a logical source, with the attributes of the maps evaluated on them.
 */
export interface RmlTranslatedSource {
  operation: RmlAlgebra.Source | RmlAlgebra.Relation;
  attributes: RmlSourceAttributes;
}

/**
 * Create an attribute that the translation has not used before.
 * @return The fresh attribute, `a0`, `a1`, and so on.
 */
export const createFreshAttribute: RmlTranslateIndir<'createFreshAttribute', RmlAlgebra.Attribute, []> = {
  name: 'createFreshAttribute',
  fun: () => context => `a${context.attributeCount++}`,
};

/**
 * Create the source operator that reads the references of the given maps from a logical source.
 * @param logicalSource The logical source. Without one, the relation is that of a single record without values, at
 * position 0, as reading only lets a triples map without logical source have maps without references.
 * @param termMaps The term maps evaluated on its records.
 * @param joinMaps The child or parent maps of join conditions evaluated on its records.
 * @return The source operator, and the attribute of each reference.
 */
export const translateSource: RmlTranslateIndir<
  'translateSource',
  RmlTranslatedSource,
  [MappingLogicalSource | undefined, RmlTermMap[], RmlExpressionMap[]]
> = {
  name: 'translateSource',
  fun: ({ SUBRULE }) => ({ algebraFactory, dataFactory }, logicalSource, termMaps, joinMaps) => {
    const attributes = SUBRULE(extractQueries, termMaps, joinMaps);
    const { record } = attributes;
    if (!logicalSource) {
      const position = dataFactory.literal('0', dataFactory.namedNode(XSD_INTEGER));
      const operation = record === undefined ?
        algebraFactory.createRelation([], [{}]) :
        algebraFactory.createRelation([ record ], [{ [record]: position }]);
      return { operation, attributes };
    }
    const queries = Object.fromEntries([ ...attributes.references.values() ]
      .flatMap(references => [ ...references ].map(([ reference, attribute ]) => [ attribute, reference ])));
    return { operation: algebraFactory.createSource(logicalSource, queries, record), attributes };
  },
};

/**
 * Give each reference of each of the given maps a fresh attribute, following Algorithm 2 (ExtractQueries).
 * Unlike Algorithm 2, two maps with the same reference get an attribute each: RML-Core evaluates each map on its own,
 * so they combine all values of a reference with several values in a record, and not only each value with itself.
 * @param termMaps The term maps, with their datatype or language maps.
 * @param joinMaps The child or parent maps of join conditions.
 * @return The attribute of each reference of each map, in the order of the maps, and of the record if a map needs it.
 */
export const extractQueries:
RmlTranslateIndir<'extractQueries', RmlSourceAttributes, [RmlTermMap[], RmlExpressionMap[]]> = {
  name: 'extractQueries',
  fun: ({ SUBRULE }) => (_, termMaps, joinMaps) => {
    const maps: RmlSourceMap[] = [
      ...termMaps.flatMap(termMap => termMap.literalMap ? [ termMap, termMap.literalMap.termMap ] : [ termMap ]),
      ...joinMaps,
    ];
    const references = new Map(maps.map(map => [
      map,
      new Map([ ...new Set(getReferences(map)) ].map(reference => [ reference, SUBRULE(createFreshAttribute) ])),
    ]));
    const needsRecord = termMaps.some(isRecordBlankNodeMap);
    return { references, ...needsRecord && { record: SUBRULE(createFreshAttribute) }};
  },
};

/**
 * Get the references of an expression map (lines 3 to 6 of Algorithm 2).
 * @param map The expression map.
 * @return Its reference, or the references of its template.
 */
function getReferences(map: RmlSourceMap): string[] {
  if (isConstantMap(map) || isRecordBlankNodeMap(map)) {
    return [];
  }
  if (isReferenceMap(map)) {
    return [ map.reference ];
  }
  return map.template.flatMap(part => isTemplateText(part) ? [] : [ part.reference ]);
}
