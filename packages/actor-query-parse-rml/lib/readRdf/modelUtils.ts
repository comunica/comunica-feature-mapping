import type { MappingLogicalSource } from '@comunica/utils-mapping';
import { getLogicalSourceKey } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { termToString } from 'rdf-string';
import { RmlVocabulary } from '../RmlVocabulary';
import type {
  RmlConstant,
  RmlRecordBlankNodeMap,
  RmlTermMap,
  RmlReferencingObjectMap,
  RmlExpressionMap,
  RmlExpressionMapConst,
  RmlExpressionMapRef,
  RmlObjectMap,
  RmlTermPosition,
  RmlTermType,
} from './model';
import type { RmlTemplatePart } from './RmlTemplate';

// Type guards and comparisons on the model, so that the rules of the translation do not inspect its shape,
// the term types that each position allows, and the description of mapping terms in errors.

/**
 * The term types that generate IRIs.
 */
const RML_IRI_TERM_TYPES: readonly RmlTermType[] = [
  RmlVocabulary.IRI,
  RmlVocabulary.URI,
  RmlVocabulary.UnsafeIRI,
  RmlVocabulary.UnsafeURI,
];

/**
 * The term types that are allowed in each position.
 */
const ALLOWED_TERM_TYPES: Record<RmlTermPosition, readonly RmlTermType[]> = {
  subject: [ ...RML_IRI_TERM_TYPES, RmlVocabulary.BlankNode ],
  predicate: RML_IRI_TERM_TYPES,
  object: [ ...RML_IRI_TERM_TYPES, RmlVocabulary.BlankNode, RmlVocabulary.Literal ],
  graph: [ ...RML_IRI_TERM_TYPES, RmlVocabulary.BlankNode ],
  datatype: RML_IRI_TERM_TYPES,
  language: [ RmlVocabulary.Literal ],
};

/**
 * Check if a position allows a term type.
 * @param position The position of the terms.
 * @param termType The IRI of the term type.
 * @return If the term type is allowed in the position, which makes it an {@link RmlTermType}.
 */
export function isAllowedTermType(position: RmlTermPosition, termType: string): termType is RmlTermType {
  return (<readonly string[]> ALLOWED_TERM_TYPES[position]).includes(termType);
}

/**
 * Get the term type of a constant, which is that of its term, whichever term type its term map declares.
 * @param constant The constant.
 * @return The term type.
 */
export function getConstantTermType(constant: RmlConstant): RmlTermType {
  return RmlVocabulary[constant.termType === 'NamedNode' ? 'IRI' : constant.termType];
}

/**
 * Check if a part of a template is fixed text, rather than a reference.
 * @param part The part of a template.
 * @return If the part is fixed text.
 */
export function isTemplateText(part: RmlTemplatePart): part is Extract<RmlTemplatePart, { text: string }> {
  return 'text' in part;
}

/**
 * Check if a term of the mapping can be generated as is, as an {@link RmlConstant}.
 *
 * Accepting a blank node deviates from RML-Core, which only allows a constant to be an IRI or a literal
 * (the last note of https://w3id.org/rml/core/spec#explicitly-defined-term-types): the label of a blank node of the
 * mapping document is not portable to the output. It is accepted as an extension, which changes no conforming
 * mapping: every record gets the blank node of the mapping, also in different graphs, unlike a generated blank node
 * (https://w3id.org/rml/core/spec#scope-of-blank-nodes).
 * @param term A term of the mapping.
 * @return If the term is a named node, blank node or literal.
 */
export function isMappingConstant(term: RDF.Term): term is RmlConstant {
  return term.termType === 'NamedNode' || term.termType === 'BlankNode' || term.termType === 'Literal';
}

/**
 * Check if a map generates a constant term.
 * @param map An expression map, or a term map.
 * @return If the map has a constant.
 */
export function isConstantMap<T extends RmlMap>(map: T): map is Extract<T, RmlExpressionMapConst> {
  return 'constant' in map;
}

/**
 * An expression map, or a term map.
 */
type RmlMap = RmlExpressionMap | RmlTermMap;

/**
 * Check if a term map generates a fresh blank node per record, as a blank node map without expression.
 * @param map A term map.
 * @return If it has no constant, reference or template.
 */
export function isRecordBlankNodeMap<T extends RmlMap>(map: T): map is Extract<T, RmlRecordBlankNodeMap> {
  return 'recordBlankNodeOf' in map;
}

/**
 * Check if a map generates the value of a reference.
 * @param map An expression map, or a term map.
 * @return If the map has a reference.
 */
export function isReferenceMap<T extends RmlMap>(map: T): map is Extract<T, RmlExpressionMapRef> {
  return 'reference' in map;
}

/**
 * Check if a map only generates terms from the values of a record, so that it needs a logical source.
 * @param map An expression map, or a term map.
 * @return If it has a reference or template, as a template without references needs a logical source too.
 */
export function isRecordValueMap(map: RmlMap): boolean {
  return !isConstantMap(map) && !isRecordBlankNodeMap(map);
}

/**
 * Check if an object map takes the subjects of another triples map as objects.
 * @param objectMap The object map.
 * @return If the object map refers to a parent triples map.
 */
export function isReferencingObjectMap(objectMap: RmlObjectMap): objectMap is RmlReferencingObjectMap {
  return 'parentSubjectMap' in objectMap;
}

/**
 * Check if two logical sources read the same records.
 * @param left A logical source, if any.
 * @param right Another logical source, if any.
 * @return If they have the same source, reference formulation and iterator, or if there is neither.
 */
export function isSameLogicalSource(left?: MappingLogicalSource, right?: MappingLogicalSource): boolean {
  if (!left || !right) {
    return left === right;
  }
  return getLogicalSourceKey(left) === getLogicalSourceKey(right) && left.iterator === right.iterator;
}

/**
 * Describe a term of the mapping in an error message.
 * @param term A term of the mapping.
 * @return The term type and the term in the string form of rdf-string, such as `Literal "Person"`.
 */
export function describeMappingTerm(term: RDF.Term): string {
  return `${term.termType} ${termToString(term)}`;
}
