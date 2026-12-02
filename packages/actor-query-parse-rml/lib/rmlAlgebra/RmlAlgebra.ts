import type * as RDF from '@rdfjs/types';

// The RML algebra of Min Oo and Hartig (https://arxiv.org/abs/2503.10385), with the changes for RML-Core of
// the README of this package: its five operators, and the extend expressions over its extension functions.
// It is independent of the SPARQL algebra, into which lib/toSparql lowers it.

/**
 * The types of the operators of the RML algebra, and of its extend expressions.
 * They differ from the types of the SPARQL algebra, so that a plan that mixes both cannot be mistaken for either.
 */
export enum Types {
  SOURCE = 'rml-source',
  EXTEND = 'rml-extend',
  PROJECT = 'rml-project',
  EQJOIN = 'rml-eqjoin',
  UNION = 'rml-union',
  EXPRESSION = 'rml-expression',
}

/**
 * The kinds of extend expressions (Definition 8).
 */
export enum ExpressionTypes {
  TERM = 'term',
  ATTRIBUTE = 'attribute',
  FUNCTION = 'function',
}

/**
 * The extension functions (Definition 7) that the translation of RML-Core uses.
 * Each one gives ϵ if an argument is ϵ, so that a missing value never generates a term.
 * Some raise a data error instead of giving ϵ, which aborts the whole mapping, as RML-Core requires.
 */
export enum Functions {
  /**
   * Function concat(v₁, …, vₙ): the string literal of the lexical forms of the literals v₁ to vₙ, in order.
   * The paper's binary concat, which is associative, and which also takes literals of other datatypes,
   * as a value can have a natural datatype in RML-Core.
   */
  CONCAT = 'concat',
  /**
   * Function iriSafe(v): the string literal of the lexical form of v, with every character that is not in the
   * iunreserved production of RFC 3987 percent-encoded (RML-Core, IRI encoding).
   */
  IRI_SAFE = 'iriSafe',
  /**
   * Function uriSafe(v): the string literal of the lexical form of v, with every character that is not unreserved
   * percent-encoded, as ENCODE_FOR_URI of SPARQL does.
   */
  URI_SAFE = 'uriSafe',
  /**
   * Function toIRI(v, base): the IRI of the lexical form of v, resolved against the base IRI,
   * which raises a data error if it is not a valid IRI.
   */
  TO_IRI = 'toIRI',
  /**
   * Function toUnsafeIRI(v, base): the IRI of the lexical form of v, resolved against the base IRI, also if it is not
   * a valid IRI (RML-Core, rml:UnsafeIRI).
   */
  TO_UNSAFE_IRI = 'toUnsafeIRI',
  /**
   * Function toBNode(v): the blank node S2B(v) of an injective function S2B from strings to blank nodes,
   * for the lexical form of v.
   */
  TO_BNODE = 'toBNode',
  /**
   * Function toLiteral(v, dt): the literal with the lexical form of v and the datatype IRI dt.
   * A datatype rdf:langString raises a data error, as it needs a language tag.
   */
  TO_LITERAL = 'toLiteral',
  /**
   * Function toLangLiteral(v, lang): the literal with the lexical form of v and the language tag of the lexical form
   * of lang, which raises a data error if it is not well-formed.
   */
  TO_LANG_LITERAL = 'toLangLiteral',
}

/**
 * An attribute of a mapping relation (the set 𝒜 of the paper).
 */
export type Attribute = string;

/**
 * The attributes that the mapping relation of an RML mapping has (as, ap, ao and ag of the paper),
 * from which Definition 3 creates an RDF dataset.
 */
export const QUAD_ATTRIBUTES = <const> {
  subject: 'subject',
  predicate: 'predicate',
  object: 'object',
  graph: 'graph',
};

/**
 * The IRI that a graph attribute has for the quads in the default graph (rr:defaultGraph in the paper).
 */
export const DEFAULT_GRAPH_IRI = 'http://w3id.org/rml/defaultGraph';

/**
 * A data source and the query that selects its context objects, which are the records of a logical source.
 */
export interface LogicalSource {
  /**
   * The URL or path of the data.
   */
  sourceUrl: string;
  /**
   * The IRI of the language that the iterator and the queries of the references are written in.
   */
  referenceFormulation: string;
  /**
   * The query q that selects the records in the data, if the reference formulation needs one.
   */
  iterator?: string;
}

/**
 * Source^(s,q,ℙ) (Definition 6): a tuple per record and per combination of the values of its queries.
 * A record without a value for a query has no tuples.
 */
export interface Source {
  type: Types.SOURCE;
  logicalSource: LogicalSource;
  /**
   * The function ℙ, from attributes to the queries (references) that give their values in a record.
   */
  queries: Record<Attribute, string>;
}

/**
 * Extend^a_φ(r) (Definition 10): extends each tuple with the value of an extend expression.
 */
export interface Extend {
  type: Types.EXTEND;
  input: Operation;
  attribute: Attribute;
  expression: Expression;
}

/**
 * Project^P(r) (Definition 11): restricts each tuple to the given attributes.
 */
export interface Project {
  type: Types.PROJECT;
  input: Operation;
  attributes: Attribute[];
}

/**
 * EqJoin^𝕁(r₁, r₂) (Definition 12): the merged tuples of two relations with disjoint attributes, that have equal
 * values for each pair of attributes of 𝕁. A value ϵ is equal to no value, not even to ϵ.
 */
export interface EqJoin {
  type: Types.EQJOIN;
  input: [ Operation, Operation ];
  /**
   * The set 𝕁 of pairs of an attribute of the left and one of the right relation.
   */
  conditions: [ Attribute, Attribute ][];
}

/**
 * Union(r₁, …, rₙ) (Definition 13): the tuples of relations with the same attributes.
 * As union is associative, it takes any number of relations; without any, it is the empty relation over
 * the {@link QUAD_ATTRIBUTES}, as is ω_spog when Algorithm 1 starts.
 */
export interface Union {
  type: Types.UNION;
  input: Operation[];
}

export type Operation = Source | Extend | Project | EqJoin | Union;

/**
 * An RDF term as extend expression, which evaluates to itself.
 */
export interface TermExpression {
  type: Types.EXPRESSION;
  subType: ExpressionTypes.TERM;
  term: RDF.NamedNode | RDF.BlankNode | RDF.Literal;
}

/**
 * An attribute as extend expression, which evaluates to the value of a tuple for it, or to ϵ without one.
 */
export interface AttributeExpression {
  type: Types.EXPRESSION;
  subType: ExpressionTypes.ATTRIBUTE;
  attribute: Attribute;
}

/**
 * An extension function applied to extend expressions, written (f, φ₁, …, φₙ) in the paper.
 */
export interface FunctionExpression {
  type: Types.EXPRESSION;
  subType: ExpressionTypes.FUNCTION;
  function: Functions;
  args: Expression[];
}

export type Expression = TermExpression | AttributeExpression | FunctionExpression;

export type Node = Operation | Expression;
