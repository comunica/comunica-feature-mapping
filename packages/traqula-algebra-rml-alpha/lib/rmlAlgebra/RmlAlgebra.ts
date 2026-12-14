import type * as RDF from '@rdfjs/types';

// The RML algebra of Min Oo and Hartig (https://arxiv.org/abs/2503.10385), with the changes for RML-Core that the
// README of this package lists.
export type Node = Operation | Expression;
export type Operation = Relation | Source | Extend | Project | EqJoin | Union;

/**
 * The types of the operators and extend expressions, which differ from those of the SPARQL algebra.
 */
export enum Types {
  RELATION = 'rml-relation',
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
 * The extension functions (Definition 7), which give ϵ if an argument is ϵ.
 */
export enum Functions {
  /**
   * Function concat(v₁, …, vₙ): the string literal of the lexical forms of the literals v₁ to vₙ.
   */
  CONCAT = 'concat',
  /**
   * Function iriSafe(v): the lexical form of v, percent-encoded outside the iunreserved characters of RFC 3987.
   */
  IRI_SAFE = 'iriSafe',
  /**
   * Function uriSafe(v): the lexical form of v, percent-encoded outside the unreserved characters, as ENCODE_FOR_URI.
   */
  URI_SAFE = 'uriSafe',
  /**
   * Function toIRI(v, base): the IRI of the lexical form of v, or of base followed by it if it is not a valid IRI by
   * itself, or a data error if that is not a valid IRI either.
   */
  TO_IRI = 'toIRI',
  /**
   * Function toURI(v, base): the IRI of the lexical form of v, or of base followed by it if it is not a valid URI by
   * itself, or a data error if that is not a valid URI either.
   */
  TO_URI = 'toURI',
  /**
   * Function toUnsafeIRI(v, base): the IRI of the lexical form of v, or of base followed by it if it has no scheme,
   * also if that is not a valid IRI.
   *
   * This deviates from the text of RML-Core: its term generation rules
   * (https://w3id.org/rml/core/spec#generated-rdf-term-of-a-term-map) raise a data error for an rml:UnsafeIRI or
   * rml:UnsafeURI term that is not a valid absolute IRI or URI, like for rml:IRI and rml:URI. Its test case RMLTC0027b
   * (https://github.com/kg-construct/rml-core/tree/main/test-cases/RMLTC0027b-JSON) expects the invalid IRI
   * <http://example.com/Person/Emily Smith> however, as does its example of an unsafe template
   * (https://w3id.org/rml/core/spec#iri-encoding), so the test case is followed.
   */
  TO_UNSAFE_IRI = 'toUnsafeIRI',
  /**
   * Function toBNode(v, g): the blank node of the lexical form of v in the graph g, by an injective function S2B, as
   * RML-Core scopes a blank node to the graph of its quad (https://w3id.org/rml/core/spec#scope-of-blank-nodes).
   * A blank node that is a graph itself is in no graph, and takes rml:defaultGraph as g.
   */
  TO_BNODE = 'toBNode',
  /**
   * Function toRecordBNode(m, p, g): the fresh blank node of term map m for the record at position p in the graph g,
   * which RML-Core gives a blank node map without expression.
   */
  TO_RECORD_BNODE = 'toRecordBNode',
  /**
   * Function toLiteral(v, dt): the literal of the lexical form of v with datatype dt, or a data error if it is
   * ill-typed, for the datatypes that RML-Core validates.
   */
  TO_LITERAL = 'toLiteral',
  /**
   * Function toLangLiteral(v, lang): the literal of the lexical form of v with language tag lang, or a data error if
   * the tag is not well-formed.
   */
  TO_LANG_LITERAL = 'toLangLiteral',
}

/**
 * An attribute of a mapping relation, which the lowering into SPARQL turns into the variable of the same name.
 * Unlike a variable, it has a value in every tuple, which can be ϵ where the variable is unbound.
 */
export type Attribute = string;

/**
 * The attributes of the relation of a mapping, from which Definition 3 creates an RDF dataset.
 */
export const QUAD_ATTRIBUTES = <const> {
  subject: 'subject',
  predicate: 'predicate',
  object: 'object',
  graph: 'graph',
};

/**
 * The quad attributes in the order subject, predicate, object and graph.
 */
export const QUAD_ATTRIBUTE_LIST: readonly Attribute[] = Object.values(QUAD_ATTRIBUTES);

/**
 * A constant RDF term, of an extend expression or of a tuple of a constant relation: an IRI or a literal, as only
 * toBNode and toRecordBNode give blank nodes.
 */
export type Term = RDF.NamedNode | RDF.Literal;

/**
 * A constant mapping relation (A, I) (Definition 2), such as the empty relation over the quad attributes that
 * Algorithm 1 starts from, or the relation of the single iteration of a triples map without logical source.
 */
export interface Relation {
  type: Types.RELATION;
  /**
   * The schema A, which can be empty.
   */
  attributes: Attribute[];
  /**
   * The tuples I, with a term per attribute.
   */
  tuples: Record<Attribute, Term>[];
}

/**
 * The source types of logical sources that this package reads from mappings. As with the types of operations, other
 * source types can exist, for engines that support them.
 */
export enum SourceTypes {
  /**
   * A document at a URL or path, such as a CSV file or an RDF document.
   */
  DOCUMENT = 'document',
  /**
   * A SPARQL endpoint (an sd:Service).
   */
  SPARQL_ENDPOINT = 'sparqlEndpoint',
}

/**
 * A logical source: the data source s and the query q of a source operator (Definition 6).
 */
export interface LogicalSource {
  /**
   * How the data is accessed, such as one of {@link SourceTypes}.
   */
  sourceType: string;
  /**
   * The URL or path of the data, or the URL of the SPARQL endpoint.
   */
  sourceUrl: string;
  /**
   * The IRI of the reference formulation: the language of the iterator and the references, which is the type of the
   * data source (Definition 4).
   */
  referenceFormulation: string;
  /**
   * The query q, an expression in the reference formulation that selects the records in the data.
   * Reference formulations with a fixed notion of records, such as the rows of CSV, need none.
   * @example `$.people[*]` for JSONPath, or a SELECT query for a SPARQL results format.
   */
  iterator?: string;
}

/**
 * Source^(s,q,ℙ) (Definition 6): a tuple per record and combination of the values of its references.
 */
export interface Source {
  type: Types.SOURCE;
  logicalSource: LogicalSource;
  /**
   * The function ℙ from attributes to references. It need not be injective: attributes with the same reference take
   * their values independently, as the product X_d of Definition 6 has a factor per attribute.
   */
  queries: Record<Attribute, string>;
  /**
   * The attribute of the position of each record in the data, an xsd:integer from 0, if a term map needs it to
   * identify the record.
   */
  recordAttribute?: Attribute;
}

/**
 * Extend^a_φ(r) (Definition 10): each tuple, extended with the value of φ for a.
 */
export interface Extend {
  type: Types.EXTEND;
  input: Operation;
  attribute: Attribute;
  expression: Expression;
}

/**
 * Project^P(r) (Definition 11): each tuple, restricted to the attributes P.
 */
export interface Project {
  type: Types.PROJECT;
  input: Operation;
  attributes: Attribute[];
}

/**
 * EqJoin^𝕁(r₁, r₂) (Definition 12): the merged tuples with equal values for each pair of 𝕁, where ϵ equals nothing.
 */
export interface EqJoin {
  type: Types.EQJOIN;
  input: [ Operation, Operation ];
  /**
   * The pairs 𝕁 of an attribute of r₁ and one of r₂.
   */
  conditions: [ Attribute, Attribute ][];
}

/**
 * Union(r₁, …, rₙ) (Definition 13): the tuples of all relations, of which there is at least one.
 */
export interface Union {
  type: Types.UNION;
  input: Operation[];
}

export type Expression = TermExpression | AttributeExpression | FunctionExpression;

/**
 * An RDF term, which evaluates to itself.
 */
export interface TermExpression {
  type: Types.EXPRESSION;
  subType: ExpressionTypes.TERM;
  term: Term;
}

/**
 * An attribute, which evaluates to the value of a tuple for it, or to ϵ.
 */
export interface AttributeExpression {
  type: Types.EXPRESSION;
  subType: ExpressionTypes.ATTRIBUTE;
  attribute: Attribute;
}

/**
 * An extension function applied to extend expressions.
 */
export interface FunctionExpression {
  type: Types.EXPRESSION;
  subType: ExpressionTypes.FUNCTION;
  function: Functions;
  args: Expression[];
}
