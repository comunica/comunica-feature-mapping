import type {
  IRmlLogicalSource,
  IRmlReferencingObjectMap,
  RmlExpressionMap,
  RmlExpressionMapConst,
  RmlExpressionMapRef,
  RmlObjectMap,
} from './model';

// Type guards and comparisons on the model, so that the rules of the translation do not inspect its shape.

/**
 * Check if a map generates a constant term.
 * @param map An expression map, or a term map.
 * @return If the map has a constant.
 */
export function isConstantMap<T extends RmlExpressionMap>(map: T): map is Extract<T, RmlExpressionMapConst> {
  return 'constant' in map;
}

/**
 * Check if a map generates the value of a reference.
 * @param map An expression map, or a term map.
 * @return If the map has a reference.
 */
export function isReferenceMap<T extends RmlExpressionMap>(map: T): map is Extract<T, RmlExpressionMapRef> {
  return 'reference' in map;
}

/**
 * Check if an object map takes the subjects of another triples map as objects.
 * @param objectMap The object map.
 * @return If the object map refers to a parent triples map.
 */
export function isReferencingObjectMap(objectMap: RmlObjectMap): objectMap is IRmlReferencingObjectMap {
  return 'parentSubjectMap' in objectMap;
}

/**
 * Check if two logical sources read the same records.
 * @param left A logical source.
 * @param right Another logical source.
 * @return If they have the same source, reference formulation and iterator.
 */
export function isSameLogicalSource(left: IRmlLogicalSource, right: IRmlLogicalSource): boolean {
  return left.sourceUrl === right.sourceUrl &&
    left.referenceFormulation === right.referenceFormulation &&
    left.iterator === right.iterator;
}
