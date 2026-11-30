import type * as RDF from '@rdfjs/types';
import type { RmlTemplatePart } from '../RmlTemplate';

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
export type RmlExpressionMapConst = { constant: RDF.Term };
export type RmlExpressionMapRef = { reference: string };
/**
 * A template, parsed into its fixed text and its references.
 */
export type RmlExpressionMapTemplate = { template: RmlTemplatePart[] };

/**
 * A map generating a term per record, or a constant term.
 * Only an object map can have a literal map, so the other term maps are {@link RmlPlainTermMap}s.
 */
export type RmlTermMap =
  | RmlExpressionMapConst
  | RmlTermMapRef
  | RmlTermMapTemplate;
export type RmlTermMapRef = RmlExpressionMapRef & RmlTermMapBase<IRmlLiteralMap>;
export type RmlTermMapTemplate = RmlExpressionMapTemplate & RmlTermMapBase<IRmlLiteralMap>;
/**
 * A term map without a literal map, such as the map of the subjects, or of the datatypes of an object map.
 */
export type RmlPlainTermMap =
  | RmlExpressionMapConst
  | RmlExpressionMapRef & RmlTermMapBase<never>
  | RmlExpressionMapTemplate & RmlTermMapBase<never>;
type RmlTermMapBase<LiteralMap> = {
  termType: string;
  baseIRI: string;
  /**
   * The map generating the datatype or the language of the literals, as a literal has at most one of both.
   */
  literalMap?: LiteralMap;
};
/**
 * A map generating the datatype or the language of the literals of an object map.
 */
export interface IRmlLiteralMap {
  position: Extract<RmlTermPosition, 'datatype' | 'language'>;
  termMap: RmlPlainTermMap;
}

/**
 * A logical source, with the IRI of its reference formulation.
 */
export interface IRmlLogicalSource {
  sourceUrl: string;
  referenceFormulation: string;
  iterator?: string;
}

/**
 * A subject map, with the classes and graph maps that apply to all quads of its triples map.
 */
export interface IRmlSubjectMap {
  termMap: RmlPlainTermMap;
  classes: RDF.Term[];
  graphMaps: RmlPlainTermMap[];
}

/**
 * The child and parent side of a join condition.
 */
export interface IRmlJoinCondition {
  child: RmlExpressionMap;
  parent: RmlExpressionMap;
}

/**
 * An object map that takes the subjects of another triples map as objects, for the records that join.
 */
export interface IRmlReferencingObjectMap {
  parentLogicalSource: IRmlLogicalSource;
  parentSubjectMap: RmlPlainTermMap;
  joinConditions: IRmlJoinCondition[];
}

export type RmlObjectMap = RmlTermMap | IRmlReferencingObjectMap;

/**
 * The maps generating the predicates, objects and graphs of quads that share a subject map.
 */
export interface IRmlQuadMap {
  predicateMap: RmlPlainTermMap;
  objectMap: RmlObjectMap;
  /**
   * At least one graph map, which is a constant default graph if the mapping gives none.
   */
  graphMaps: RmlPlainTermMap[];
}

/**
 * A triples map, read from the mapping graph.
 */
export interface IRmlTriplesMap {
  logicalSource: IRmlLogicalSource;
  /**
   * The map generating the subjects. Its classes and graph maps are part of the quad maps.
   */
  subjectMap: RmlPlainTermMap;
  quadMaps: IRmlQuadMap[];
}
