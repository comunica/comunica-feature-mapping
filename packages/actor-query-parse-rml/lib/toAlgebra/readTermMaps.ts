import type * as RDF from '@rdfjs/types';
import { parseRmlTemplate } from '../RmlTemplate';
import { RmlVocabulary } from '../RmlVocabulary';
import type { RmlReadContext, RmlReadIndir } from './core';
import type {
  RmlLiteralMap,
  RmlExpressionMap,
  RmlPlainTermMap,
  RmlTermMap,
  RmlTermPosition,
  RmlTermType,
} from './model';
import {
  describeMappingTerm,
  getConstantTermTypes,
  isAllowedTermType,
  isConstantMap,
  isMappingConstant,
  isReferenceMap,
} from './modelUtils';

// Reading term maps from the mapping graph into the model.

const WELL_FORMED_LANGUAGE_TAG = /^(?:[a-z]{2,8}|[ix])(?:-[a-z\d]{1,8})*$/iu;

/**
 * The part of the context that a lookup in the graph of the mapping that is being read needs.
 */
type RmlGraphReadContext = Pick<RmlReadContext, 'mapping' | 'currentGraph'>;

/**
 * The properties that give the terms of a term map a datatype or language.
 */
const LITERAL_PROPERTIES = [
  RmlVocabulary.datatype,
  RmlVocabulary.datatypeMap,
  RmlVocabulary.language,
  RmlVocabulary.languageMap,
];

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
RmlReadIndir<'readTermMaps', RmlPlainTermMap[], [RDF.Term, string, string, RmlTermPosition, string]> = {
  name: 'readTermMaps',
  fun: ({ SUBRULE }) => ({ mapping, currentGraph }, resource, termMapProperty, constantProperty, position, baseIRI) => [
    ...mapping.getObjects(resource, constantProperty, currentGraph)
      .map(constant => SUBRULE(readConstantTermMap, constant, position)),
    ...mapping.getObjects(resource, termMapProperty, currentGraph)
      .map(termMap => SUBRULE(readTermMap, termMap, position, baseIRI)),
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
export const readTermMap: RmlReadIndir<'readTermMap', RmlPlainTermMap, [RDF.Term, RmlTermPosition, string]> = {
  name: 'readTermMap',
  fun: ({ SUBRULE }) => ({ mapping, currentGraph }, termMap, position, baseIRI) => {
    const expressionMap = SUBRULE(readExpressionMap, termMap);

    // Only object maps generate literals with a datatype or language, so it would be dropped silently.
    // Rejecting it before reading it also keeps a datatype or language map from referring back to itself,
    // which would make the reading recurse forever.
    const literalProperty = findLiteralProperty({ mapping, currentGraph }, termMap);
    if (literalProperty) {
      const kind = isConstantMap(expressionMap) ? 'constant term' : position;
      throw createLiteralPropertyError(literalProperty, termMap, kind);
    }

    if (isConstantMap(expressionMap)) {
      const declaredTermType = mapping.getOptionalObject(termMap, RmlVocabulary.termType, currentGraph)?.value;
      return SUBRULE(readConstantTermMap, expressionMap.constant, position, declaredTermType);
    }

    // Objects are literals by default, unless they are templated
    const isLiteralByDefault = position === 'language' || (position === 'object' && isReferenceMap(expressionMap));
    const termType = readTermType({ mapping, currentGraph }, termMap, position, isLiteralByDefault);
    return { ...expressionMap, termType, baseIRI };
  },
};

/**
 * Read an object map that does not refer to a parent triples map, with the map of the datatype or language of its
 * literals, if any.
 * @param objectMap The object map.
 * @param baseIRI The IRI that generated relative IRIs are resolved against.
 * @return The term map.
 * @throws Error if the object map has a datatype or language on a constant or on a term map that does not generate
 * literals, more than one datatype or language, or if {@link readTermMap} rejects it.
 * @example objectMap
 * ```turtle
 * _:objectMap                                          # ← this term
 *     rml:reference "age" ;
 *     rml:termType rml:Literal ;
 *     rml:datatype xsd:integer .
 * ```
 */
export const readObjectTermMap: RmlReadIndir<'readObjectTermMap', RmlTermMap, [RDF.Term, string]> = {
  name: 'readObjectTermMap',
  fun: ({ SUBRULE }) => ({ mapping, currentGraph }, objectMap, baseIRI) => {
    const literalProperty = findLiteralProperty({ mapping, currentGraph }, objectMap);
    if (!literalProperty) {
      return SUBRULE(readTermMap, objectMap, 'object', baseIRI);
    }

    // A constant is generated as is, so it would drop the datatype or language silently
    const expressionMap = SUBRULE(readExpressionMap, objectMap);
    if (isConstantMap(expressionMap)) {
      throw createLiteralPropertyError(literalProperty, objectMap, 'constant term');
    }

    const [ literalMap, ...otherLiteralMaps ] = [
      ...SUBRULE(readTermMaps, objectMap, RmlVocabulary.datatypeMap, RmlVocabulary.datatype, 'datatype', baseIRI)
        .map<RmlLiteralMap>(datatypeMap => ({ position: 'datatype', termMap: datatypeMap })),
      ...SUBRULE(readTermMaps, objectMap, RmlVocabulary.languageMap, RmlVocabulary.language, 'language', baseIRI)
        .map<RmlLiteralMap>(languageMap => ({ position: 'language', termMap: languageMap })),
    ];
    // A literal has one datatype or one language, so more would be dropped silently
    if (otherLiteralMaps.length > 0) {
      throw new Error(`Expected at most one datatype or language on the RML term map ${objectMap.value}`);
    }

    // Objects with a datatype or language are literals by default, and other term types would drop it silently
    const termType = readTermType({ mapping, currentGraph }, objectMap, 'object', true);
    if (termType !== RmlVocabulary.Literal) {
      throw new Error(`Expected no datatype or language on the RML term map ${objectMap.value} of term type <${
        termType}>`);
    }

    return { ...expressionMap, termType, baseIRI, literalMap };
  },
};

/**
 * Find a property that gives the terms of a term map a datatype or language.
 * @param context The mapping, and the graph of it to read.
 * @param termMap The term map.
 * @return The IRI of the first such property that the term map has, if any.
 */
function findLiteralProperty(context: RmlGraphReadContext, termMap: RDF.Term): string | undefined {
  return LITERAL_PROPERTIES
    .find(property => context.mapping.getObjects(termMap, property, context.currentGraph).length > 0);
}

/**
 * Create the error for a datatype or language on a term map that would drop it silently.
 * @param literalProperty The IRI of the property that gives the datatype or language.
 * @param termMap The term map.
 * @param kind The kind of term map, such as 'constant term' or 'subject'.
 * @return The error.
 */
function createLiteralPropertyError(literalProperty: string, termMap: RDF.Term, kind: string): Error {
  return new Error(`The RML property <${literalProperty}> is not supported on the ${kind} map ${termMap.value}`);
}

/**
 * Read the term type that a term map declares, or else its default, for a term map that is not a constant.
 * @param context The mapping, and the graph of it to read.
 * @param termMap The term map.
 * @param position The position of the terms that the term map generates.
 * @param isLiteralByDefault If the term map generates literals without a declared term type, or else IRIs.
 * @return The term type.
 * @throws Error if the position does not allow the term type.
 */
function readTermType(
  context: RmlGraphReadContext,
  termMap: RDF.Term,
  position: RmlTermPosition,
  isLiteralByDefault: boolean,
): RmlTermType {
  const termType = context.mapping.getOptionalObject(termMap, RmlVocabulary.termType, context.currentGraph)?.value ??
    (isLiteralByDefault ? RmlVocabulary.Literal : RmlVocabulary.IRI);
  if (!isAllowedTermType(position, termType)) {
    throw new Error(`The RML term type <${termType}> is not supported for a ${position}`);
  }
  return termType;
}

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
RmlReadIndir<'readConstantTermMap', RmlPlainTermMap, [RDF.Term, RmlTermPosition, string?]> = {
  name: 'readConstantTermMap',
  fun: () => ({ dataFactory }, constant, position, declaredTermType) => {
    const createNotAllowedError = (): Error => new Error(
        `The constant ${describeMappingTerm(constant)} is not allowed as RML ${declaredTermType ? `<${declaredTermType}> ` : ''}${position}`,
    );

    // A variable or a triple term cannot be generated as is
    if (!isMappingConstant(constant)) {
      throw createNotAllowedError();
    }
    const termTypes: readonly string[] = getConstantTermTypes(constant);
    const isAllowedInPosition = termTypes.some(termType => isAllowedTermType(position, termType));
    const matchesDeclaredTermType = declaredTermType === undefined || termTypes.includes(declaredTermType);
    if (!isAllowedInPosition || !matchesDeclaredTermType) {
      throw createNotAllowedError();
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
export const readExpressionMap: RmlReadIndir<'readExpressionMap', RmlExpressionMap, [RDF.Term]> = {
  name: 'readExpressionMap',
  fun: () => ({ mapping, currentGraph }, expressionMap) => {
    const constant = mapping.getOptionalObject(expressionMap, RmlVocabulary.constant, currentGraph);
    const reference = mapping.getOptionalObject(expressionMap, RmlVocabulary.reference, currentGraph)?.value;
    const template = mapping.getOptionalObject(expressionMap, RmlVocabulary.template, currentGraph)?.value;

    // Only one of them can be used, so more would be dropped silently
    if ([ constant, reference, template ].filter(value => value !== undefined).length !== 1) {
      throw new Error(`Expected exactly one constant, reference or template on the RML map ${expressionMap.value}`);
    }

    if (constant) {
      // A variable or a triple term cannot be generated as is
      if (!isMappingConstant(constant)) {
        throw new Error(
            `The constant ${describeMappingTerm(constant)} is not supported on the RML map ${expressionMap.value}`,
        );
      }
      return { constant };
    }
    return reference === undefined ? { template: parseRmlTemplate(template!) } : { reference };
  },
};
