import type * as RDF from '@rdfjs/types';
import type { RmlAlgebra } from '../rmlAlgebra';
import type { RmlVocabulary } from '../RmlVocabulary';
import type { RmlTemplatePart } from './RmlTemplate';

type Satisfies<T extends U, U> = T;
/**
 * The positions of the terms that a term map generates: those of a quad, and the datatype and language of a literal.
 */
export type RmlTermPosition = Satisfies<
    | 'subject'
    | 'predicate'
    | 'object'
    | 'graph'
    | 'datatype'
    | 'language',
    keyof RDF.Quad | keyof RDF.Literal
>;

/**
 * A map generating a value per record, or a constant term.
 */
export type RmlExpressionMap =
    | RmlExpressionMapConst
    | RmlExpressionMapRef
    | RmlExpressionMapTemplate;
export type RmlExpressionMapConst = { constant: RmlConstant };
/**
 * A term that a mapping can generate as is: an IRI or a literal, and not a blank node, variable or triple term.
 * The default graph is the IRI rml:defaultGraph, as in the RML algebra.
 */
export type RmlConstant = RmlAlgebra.Term;
export type RmlExpressionMapRef = { reference: string };
/**
 * A template, parsed into its fixed text and its references.
 */
export type RmlExpressionMapTemplate = { template: RmlTemplatePart[] };
/**
 * A blank node map without expression, which generates a fresh blank node per record, by the identity of the map, of
 * the triples map that evaluates it, and of the graph of the mapping that holds them.
 */
export type RmlRecordBlankNodeMap = { recordBlankNodeOf: string };

/**
 * The IRI of a term type that a term map can generate.
 */
export type RmlTermType =
  | typeof RmlVocabulary.IRI
  | typeof RmlVocabulary.URI
  | typeof RmlVocabulary.UnsafeIRI
  | typeof RmlVocabulary.UnsafeURI
  | typeof RmlVocabulary.BlankNode
  | typeof RmlVocabulary.Literal;

/**
 * A map generating a term per record, or a constant term.
 * Only an object map can be an {@link RmlLiteralTermMap}, so the other term maps are {@link RmlPlainTermMap}s.
 */
export type RmlTermMap = RmlPlainTermMap | RmlLiteralTermMap;
/**
 * A map that is evaluated on the records of a logical source: an expression map, or a term map.
 */
export type RmlMap = RmlExpressionMap | RmlTermMap;
/**
 * A term map without a literal map, such as the map of the subjects, or of the datatypes of an object map.
 */
export type RmlPlainTermMap =
  (RmlExpressionMapConst | RmlRecordBlankNodeMap | RmlRecordTermMap) & { literalMap?: never };
/**
 * A term map generating a term per record from its values, with the term type of those terms.
 */
type RmlRecordTermMap = (RmlExpressionMapRef | RmlExpressionMapTemplate) & {
  termType: RmlTermType;
  /**
   * The IRI that generated relative IRIs follow.
   */
  baseIRI: string;
};
/**
 * A term map generating literals, or a constant literal, with a map generating their datatype or language.
 */
export type RmlLiteralTermMap = (
  { constant: RDF.Literal } | RmlRecordTermMap & { termType: typeof RmlVocabulary.Literal }
) & {
  /**
   * The map generating the datatype or the language of the literals, as a literal has at most one of both.
   */
  literalMap: RmlLiteralMap;
};
/**
 * A map generating the datatype or the language of the literals of an object map.
 */
export type RmlLiteralMap = {
  position: Extract<RmlTermPosition, 'datatype' | 'language'>;
  termMap: RmlPlainTermMap;
};

/**
 * A subject map, with the classes and graph maps that apply to all quads of its triples map.
 */
export type RmlSubjectMap = {
  termMap: RmlPlainTermMap;
  classes: RDF.NamedNode[];
  graphMaps: RmlPlainTermMap[];
};

/**
 * The child and parent side of a join condition.
 */
export type RmlJoinCondition = {
  child: RmlExpressionMap;
  parent: RmlExpressionMap;
};

/**
 * An object map that takes the subjects of another triples map as objects, for the records that join on at least one
 * join condition.
 */
export type RmlReferencingObjectMap = {
  /**
   * The logical source of the parent triples map, if it has one.
   */
  parentLogicalSource?: RmlAlgebra.LogicalSource;
  parentSubjectMap: RmlPlainTermMap;
  joinConditions: RmlJoinCondition[];
};

export type RmlObjectMap = RmlTermMap | RmlReferencingObjectMap;

/**
 * The maps generating the predicates, objects and graphs of quads that share a subject map.
 */
export type RmlQuadMap = {
  predicateMap: RmlPlainTermMap;
  objectMap: RmlObjectMap;
  /**
   * At least one graph map, which is a constant default graph if the mapping gives none.
   */
  graphMaps: RmlPlainTermMap[];
};

/**
 * A triples map, read from the mapping graph.
 */
export type RmlTriplesMap = {
  /**
   * The logical source, which a triples map can only do without if none of its maps has a reference or template,
   * as it then has a single iteration without values.
   */
  logicalSource?: RmlAlgebra.LogicalSource;
  /**
   * The map generating the subjects. Its classes and graph maps are part of the quad maps.
   */
  subjectMap: RmlPlainTermMap;
  quadMaps: RmlQuadMap[];
};

/**
 * A triples map in the normal form of the RML algebra: with a single predicate map, a single object map and a single
 * graph map, and only referencing object maps with join conditions.
 */
export type RmlNormalizedTriplesMap = Omit<RmlTriplesMap, 'quadMaps'> & Omit<RmlQuadMap, 'graphMaps'> & {
  graphMap: RmlPlainTermMap;
};
