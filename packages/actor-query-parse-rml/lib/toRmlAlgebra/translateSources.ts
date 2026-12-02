import type { RmlExpressionMap, RmlLogicalSourceDefinition, RmlTermMap } from '../readRdf';
import { isConstantMap, isReferenceMap, isTemplateText } from '../readRdf';
import type { RmlAlgebra } from '../rmlAlgebra';
import type { RmlTranslateIndir } from './core';

// Translating logical sources into source operators, following Algorithm 2 of https://arxiv.org/abs/2503.10385.

/**
 * The attribute of each reference that a source operator reads, the inverse of its function ℙ.
 */
export type RmlSourceAttributes = Map<string, RmlAlgebra.Attribute>;

/**
 * A source operator, with the attribute of each reference it reads.
 */
export interface RmlTranslatedSource {
  operation: RmlAlgebra.Source;
  attributes: RmlSourceAttributes;
}

/**
 * Create an attribute that the translation has not used before.
 * @return The fresh attribute, `a0`, `a1`, and so on.
 */
export const translateFreshAttribute: RmlTranslateIndir<'translateFreshAttribute', RmlAlgebra.Attribute, []> = {
  name: 'translateFreshAttribute',
  fun: () => context => `a${context.attributeCount++}`,
};

/**
 * Create the source operator that reads the references of the given maps from a logical source.
 * @param logicalSource The logical source.
 * @param termMaps The term maps evaluated on its records.
 * @param joinMaps The child or parent maps of join conditions evaluated on its records.
 * @return The source operator, and the attribute of each reference.
 */
export const translateSource: RmlTranslateIndir<
  'translateSource',
  RmlTranslatedSource,
  [RmlLogicalSourceDefinition, RmlTermMap[], RmlExpressionMap[]]
> = {
  name: 'translateSource',
  fun: ({ SUBRULE }) => ({ algebraFactory }, logicalSource, termMaps, joinMaps) => {
    const attributes = SUBRULE(extractQueries, termMaps, joinMaps);
    const queries: Record<RmlAlgebra.Attribute, string> = {};
    for (const [ reference, attribute ] of attributes) {
      queries[attribute] = reference;
    }
    return { operation: algebraFactory.createSource(logicalSource, queries), attributes };
  },
};

/**
 * Give each reference of the given maps a fresh attribute, following Algorithm 2 (ExtractQueries).
 * @param termMaps The term maps, with their datatype or language maps.
 * @param joinMaps The child or parent maps of join conditions.
 * @return The attribute of each reference, in the order of the maps.
 */
export const extractQueries:
RmlTranslateIndir<'extractQueries', RmlSourceAttributes, [RmlTermMap[], RmlExpressionMap[]]> = {
  name: 'extractQueries',
  fun: ({ SUBRULE }) => (_, termMaps, joinMaps) => {
    const maps: RmlExpressionMap[] = [
      ...termMaps.flatMap(termMap => 'literalMap' in termMap && termMap.literalMap ?
          [ termMap, termMap.literalMap.termMap ] :
          [ termMap ]),
      ...joinMaps,
    ];
    const attributes: RmlSourceAttributes = new Map();
    for (const map of maps) {
      for (const reference of getReferences(map)) {
        if (!attributes.has(reference)) {
          attributes.set(reference, SUBRULE(translateFreshAttribute));
        }
      }
    }
    return attributes;
  },
};

/**
 * Get the references of an expression map (lines 3 to 6 of Algorithm 2).
 * @param map The expression map.
 * @return Its reference, or the references of its template.
 */
function getReferences(map: RmlExpressionMap): string[] {
  if (isConstantMap(map)) {
    return [];
  }
  if (isReferenceMap(map)) {
    return [ map.reference ];
  }
  return map.template.flatMap(part => isTemplateText(part) ? [] : [ part.reference ]);
}
