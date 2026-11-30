import type * as RDF from '@rdfjs/types';
import { parseRmlTemplate } from '../RmlTemplate';
import { RML_NAMESPACE, RmlVocabulary } from '../RmlVocabulary';
import type { RmlAlgebraIndir } from './core';
import type {
  IRmlLiteralMap,
  RmlExpressionMap,
  RmlPlainTermMap,
  RmlTermMap,
  RmlTermPosition,
  RmlTermType,
} from './model';
import { isConstantMap, isMappingConstant, isReferenceMap } from './modelUtils';

// Reading term maps from the mapping graph into the model.

const IRI_TERM_TYPES: RmlTermType[] = [ RmlVocabulary.IRI, RmlVocabulary.URI, RmlVocabulary.UnsafeIRI ];

/**
 * The term types that are allowed in each position.
 */
const ALLOWED_TERM_TYPES: Record<RmlTermPosition, RmlTermType[]> = {
  subject: [ ...IRI_TERM_TYPES, RmlVocabulary.BlankNode ],
  predicate: IRI_TERM_TYPES,
  object: [ ...IRI_TERM_TYPES, RmlVocabulary.BlankNode, RmlVocabulary.Literal ],
  graph: [ ...IRI_TERM_TYPES, RmlVocabulary.BlankNode ],
  datatype: IRI_TERM_TYPES,
  language: [ RmlVocabulary.Literal ],
};

/**
 * Check if a position allows a term type.
 * @param position The position of the terms.
 * @param termType The IRI of the term type.
 * @return If the term type is allowed in the position, which makes it an {@link RmlTermType}.
 */
function isAllowedTermType(position: RmlTermPosition, termType: string): termType is RmlTermType {
  return (<string[]> ALLOWED_TERM_TYPES[position]).includes(termType);
}

const WELL_FORMED_LANGUAGE_TAG = /^(?:[a-z]{2,8}|[ix])(?:-[a-z\d]{1,8})*$/iu;

/**
 * Read the term maps of a resource, including those written with the constant shortcut.
 * @param resource The resource that has the term maps.
 * @param termMapProperty The IRI of the property that refers to a term map.
 * @param constantProperty The IRI of the shortcut property that refers to a constant term.
 * @param position The position of the terms that the term maps generate.
 * @param baseIRI The IRI that generated relative IRIs are resolved against.
 * @return The term maps.
 * @example resource, with the properties rml:predicateMap and rml:predicate
 * ```turtle
 * _:predicateObjectMap                                 # ← this term
 *     rml:predicate ex:name ;                          # a constant
 *     rml:predicateMap [ rml:template "http://ex.org/{field}" ] .   # a term map
 * ```
 */
export const readTermMaps:
RmlAlgebraIndir<'readTermMaps', RmlPlainTermMap[], [RDF.Term, string, string, RmlTermPosition, string]> = {
  name: 'readTermMaps',
  fun: ({ SUBRULE }) => ({ mapping }, resource, termMapProperty, constantProperty, position, baseIRI) => [
    ...mapping.getObjects(resource, constantProperty).map(constant => SUBRULE(readConstantTermMap, constant, position)),
    ...mapping.getObjects(resource, termMapProperty).map(termMap => SUBRULE(readTermMap, termMap, position, baseIRI)),
  ],
};

/**
 * Read a term map without a literal map, which only an object map can have.
 * @param termMap The term map.
 * @param position The position of the terms that the term map generates.
 * @param baseIRI The IRI that generated relative IRIs are resolved against.
 * @return The term map.
 * @throws Error if the term map has no constant, reference or template, a term type its position does not allow,
 * or a datatype or language.
 * @example termMap
 * ```turtle
 * _:termMap                                            # ← this term
 *     rml:template "http://ex.org/person/{id}" ;
 *     rml:termType rml:IRI .
 * ```
 */
export const readTermMap: RmlAlgebraIndir<'readTermMap', RmlPlainTermMap, [RDF.Term, RmlTermPosition, string]> = {
  name: 'readTermMap',
  fun: ({ SUBRULE }) => ({ mapping }, termMap, position, baseIRI) => {
    const expressionMap = SUBRULE(readExpressionMap, termMap);
    const declaredTermType = mapping.getOptionalObject(termMap, RmlVocabulary.termType)?.value;

    // A constant is generated as is, and only object maps generate literals with a datatype or language,
    // so a datatype or language would be dropped silently.
    // Rejecting it before reading it also keeps a datatype or language map from referring back to itself,
    // which would make the reading recurse forever.
    const literalProperty = [
      RmlVocabulary.datatype,
      RmlVocabulary.datatypeMap,
      RmlVocabulary.language,
      RmlVocabulary.languageMap,
    ].find(property => mapping.getOptionalObject(termMap, property));
    if (literalProperty) {
      throw new Error(`The RML property <${literalProperty}> is not supported on the ${
        isConstantMap(expressionMap) ? 'constant term' : position} map ${termMap.value}`);
    }

    if (isConstantMap(expressionMap)) {
      return SUBRULE(readConstantTermMap, expressionMap.constant, position, declaredTermType);
    }

    // Objects are literals by default, unless they are templated
    const isLiteralByDefault = position === 'language' || (position === 'object' && isReferenceMap(expressionMap));

    const termType = declaredTermType ?? (isLiteralByDefault ? RmlVocabulary.Literal : RmlVocabulary.IRI);
    if (!isAllowedTermType(position, termType)) {
      throw new Error(`The RML term type <${termType}> is not supported for a ${position}`);
    }

    return { ...expressionMap, termType, baseIRI };
  },
};

/**
 * Read an object map that does not refer to a parent triples map, with the map of the datatype or language of its
 * literals, if any.
 * @param objectMap The object map.
 * @param baseIRI The IRI that generated relative IRIs are resolved against.
 * @return The term map.
 * @throws Error if the object map has more than one datatype or language, or one on a constant or on a term map that
 * does not generate literals, or if {@link readTermMap} rejects it.
 * @example objectMap
 * ```turtle
 * _:objectMap                                          # ← this term
 *     rml:reference "age" ;
 *     rml:termType rml:Literal ;
 *     rml:datatype xsd:integer .
 * ```
 */
export const readObjectTermMap: RmlAlgebraIndir<'readObjectTermMap', RmlTermMap, [RDF.Term, string]> = {
  name: 'readObjectTermMap',
  fun: ({ SUBRULE }) => ({ mapping }, objectMap, baseIRI) => {
    const literalMaps = [
      ...SUBRULE(readTermMaps, objectMap, RmlVocabulary.datatypeMap, RmlVocabulary.datatype, 'datatype', baseIRI)
        .map<IRmlLiteralMap>(datatypeMap => ({ position: 'datatype', termMap: datatypeMap })),
      ...SUBRULE(readTermMaps, objectMap, RmlVocabulary.languageMap, RmlVocabulary.language, 'language', baseIRI)
        .map<IRmlLiteralMap>(languageMap => ({ position: 'language', termMap: languageMap })),
    ];
    // A literal has one datatype or one language, so more would be dropped silently
    if (literalMaps.length > 1) {
      throw new Error(`Expected at most one datatype or language on the RML term map ${objectMap.value}`);
    }
    const literalMap = literalMaps.at(0);
    if (!literalMap) {
      return SUBRULE(readTermMap, objectMap, 'object', baseIRI);
    }

    // A constant would drop the datatype or language silently, which readTermMap rejects like on any constant
    const expressionMap = SUBRULE(readExpressionMap, objectMap);
    if (isConstantMap(expressionMap)) {
      return SUBRULE(readTermMap, objectMap, 'object', baseIRI);
    }

    // Objects with a datatype or language are literals by default, and other term types would drop it silently
    const termType = mapping.getOptionalObject(objectMap, RmlVocabulary.termType)?.value ?? RmlVocabulary.Literal;
    if (termType !== RmlVocabulary.Literal) {
      throw new Error(`Expected no datatype or language on the RML term map ${objectMap.value} of term type <${
        termType}>`);
    }

    return { ...expressionMap, termType, baseIRI, literalMap };
  },
};

/**
 * Create the term map of a constant term.
 * @param constant The constant term.
 * @param position The position of the term.
 * @param declaredTermType The IRI of the term type that the term map declares, if any.
 * @return The term map.
 * @throws Error if the constant is not allowed in its position, or does not have the declared term type.
 * @example constant
 * ```turtle
 * _:termMap rml:constant ex:Person .                   # ← ex:Person is this term
 * _:predicateObjectMap rml:object "unknown" .          # ← and so is "unknown", written with the shortcut
 * ```
 */
export const readConstantTermMap:
RmlAlgebraIndir<'readConstantTermMap', RmlPlainTermMap, [RDF.Term, RmlTermPosition, string?]> = {
  name: 'readConstantTermMap',
  fun: () => ({ dataFactory }, constant, position, declaredTermType) => {
    // A named node matches any of the IRI term types
    const ownTermType = `${RML_NAMESPACE}${constant.termType}`;
    const termTypes: string[] = constant.termType === 'NamedNode' ? IRI_TERM_TYPES : [ ownTermType ];
    const isAllowedInPosition = termTypes.some(termType => isAllowedTermType(position, termType));
    const matchesDeclaredTermType = declaredTermType === undefined || termTypes.includes(declaredTermType);
    if (!isMappingConstant(constant) || !isAllowedInPosition || !matchesDeclaredTermType) {
      throw new Error(`The constant ${constant.termType} '${constant.value}' is not allowed as RML ${
        declaredTermType ? `<${declaredTermType}> ` : ''}${position}`);
    }

    if (position === 'language' && !WELL_FORMED_LANGUAGE_TAG.test(constant.value)) {
      throw new Error(`The RML language tag '${constant.value}' is not well-formed`);
    }

    if (position === 'graph' && constant.value === RmlVocabulary.defaultGraph) {
      return { constant: dataFactory.defaultGraph() };
    }
    return { constant };
  },
};

/**
 * Read the constant, reference or template of an expression map.
 * @param expressionMap The expression map.
 * @return The expression map, with its template parsed into its fixed text and its references.
 * @throws Error if the expression map does not have exactly one constant, reference or template, if its constant is
 * a variable or a triple term, or if its template is invalid.
 * @example expressionMap, with one of
 * ```turtle
 * _:expressionMap rml:constant "Belgium" .             # ← _:expressionMap is this term
 * _:expressionMap rml:reference "country" .
 * _:expressionMap rml:template "http://ex.org/{country}" .
 * ```
 */
export const readExpressionMap: RmlAlgebraIndir<'readExpressionMap', RmlExpressionMap, [RDF.Term]> = {
  name: 'readExpressionMap',
  fun: () => ({ mapping }, expressionMap) => {
    const constant = mapping.getOptionalObject(expressionMap, RmlVocabulary.constant);
    const reference = mapping.getOptionalObject(expressionMap, RmlVocabulary.reference)?.value;
    const template = mapping.getOptionalObject(expressionMap, RmlVocabulary.template)?.value;

    // Only one of them can be used, so more would be dropped silently
    if ([ constant, reference, template ].filter(value => value !== undefined).length !== 1) {
      throw new Error(`Expected exactly one constant, reference or template on the RML map ${expressionMap.value}`);
    }

    if (constant) {
      // A variable or a triple term cannot be generated as is
      if (!isMappingConstant(constant)) {
        throw new Error(`The constant ${constant.termType} '${constant.value}' is not supported on the RML map ${
          expressionMap.value}`);
      }
      return { constant };
    }
    return reference === undefined ? { template: parseRmlTemplate(template!) } : { reference };
  },
};
