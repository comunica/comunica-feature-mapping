export const RML_NAMESPACE = 'http://w3id.org/rml/';

/**
 * The terms of the RML vocabulary that the translation reads.
 * A mapping that uses another property of the vocabulary is rejected, as ignoring it would give a different graph.
 */
export const RmlVocabulary = <const> {
  logicalSource: `${RML_NAMESPACE}logicalSource`,
  source: `${RML_NAMESPACE}source`,
  path: `${RML_NAMESPACE}path`,
  root: `${RML_NAMESPACE}root`,
  CurrentWorkingDirectory: `${RML_NAMESPACE}CurrentWorkingDirectory`,
  MappingDirectory: `${RML_NAMESPACE}MappingDirectory`,
  referenceFormulation: `${RML_NAMESPACE}referenceFormulation`,
  CSV: `${RML_NAMESPACE}CSV`,
  iterator: `${RML_NAMESPACE}iterator`,

  subject: `${RML_NAMESPACE}subject`,
  subjectMap: `${RML_NAMESPACE}subjectMap`,
  class: `${RML_NAMESPACE}class`,
  predicateObjectMap: `${RML_NAMESPACE}predicateObjectMap`,
  predicate: `${RML_NAMESPACE}predicate`,
  predicateMap: `${RML_NAMESPACE}predicateMap`,
  object: `${RML_NAMESPACE}object`,
  objectMap: `${RML_NAMESPACE}objectMap`,
  graph: `${RML_NAMESPACE}graph`,
  graphMap: `${RML_NAMESPACE}graphMap`,
  defaultGraph: `${RML_NAMESPACE}defaultGraph`,

  constant: `${RML_NAMESPACE}constant`,
  reference: `${RML_NAMESPACE}reference`,
  template: `${RML_NAMESPACE}template`,
  termType: `${RML_NAMESPACE}termType`,
  IRI: `${RML_NAMESPACE}IRI`,
  URI: `${RML_NAMESPACE}URI`,
  UnsafeIRI: `${RML_NAMESPACE}UnsafeIRI`,
  UnsafeURI: `${RML_NAMESPACE}UnsafeURI`,
  BlankNode: `${RML_NAMESPACE}BlankNode`,
  Literal: `${RML_NAMESPACE}Literal`,
  datatype: `${RML_NAMESPACE}datatype`,
  datatypeMap: `${RML_NAMESPACE}datatypeMap`,
  language: `${RML_NAMESPACE}language`,
  languageMap: `${RML_NAMESPACE}languageMap`,
  baseIRI: `${RML_NAMESPACE}baseIRI`,

  parentTriplesMap: `${RML_NAMESPACE}parentTriplesMap`,
  joinCondition: `${RML_NAMESPACE}joinCondition`,
  child: `${RML_NAMESPACE}child`,
  childMap: `${RML_NAMESPACE}childMap`,
  parent: `${RML_NAMESPACE}parent`,
  parentMap: `${RML_NAMESPACE}parentMap`,
};

/**
 * The base IRI if neither the triples map nor the environment gives one. RML-Core sets no default.
 */
export const DEFAULT_BASE_IRI = 'http://example.org/';

/**
 * A well-formed language tag, as RML accepts it for a language map, which also checks the language tags that a mapping
 * generates.
 */
export const WELL_FORMED_LANGUAGE_TAG = /^(?:[a-z]{2,8}(?:-[a-z\d]{1,8})*|[ix](?:-[a-z\d]{1,8})+)$/iu;

/**
 * The property of an sd:Service that gives the URL of its SPARQL endpoint.
 */
export const SD_ENDPOINT = 'http://www.w3.org/ns/sparql-service-description#endpoint';
/**
 * The prefix of the reference formulations of SPARQL results formats, of which the iterator is a SELECT query over the
 * source, and a reference is a variable.
 */
export const FORMATS_SPARQL_RESULTS = 'http://www.w3.org/ns/formats/SPARQL_Results_';
/**
 * The reference formulation of SPARQL JSON results.
 */
export const FORMATS_SPARQL_RESULTS_JSON = `${FORMATS_SPARQL_RESULTS}JSON`;

export const RDF_TYPE = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type';
export const RDF_LANG_STRING = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#langString';
export const XSD_STRING = 'http://www.w3.org/2001/XMLSchema#string';
export const XSD_INTEGER = 'http://www.w3.org/2001/XMLSchema#integer';
